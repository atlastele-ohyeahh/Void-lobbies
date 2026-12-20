import { useRef, useState, type FormEvent } from 'react';
import { Crown, Users, UserMinus, Camera } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Field';
import { Badge } from '@/components/ui/Badge';
import { CardSkeleton } from '@/components/ui/Skeleton';
import { EmptyState, ErrorState } from '@/components/ui/States';
import { ConfirmDialog } from '@/components/ui/Dialog';
import { useToast } from '@/components/ui/Toast';
import { useAuth } from '@/app/AuthProvider';
import { useAsync } from '@/hooks/useAsync';
import { api } from '@/lib/api';
import { extOf, uploadImage } from '@/lib/upload';
import { fmtDateTime } from '@/lib/format';
import type { TeamView } from '@/lib/types';

interface Invite { id: string; teamName: string; expiresAt: string }

function CreateTeam({ onDone }: { onDone: () => void }) {
  const toast = useToast();
  const [name, setName] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!/^[\p{L}\p{N} _.\-!]{3,24}$/u.test(name.trim())) { setErr('Use 3 to 24 letters, numbers, spaces or . _ - !'); return; }
    setErr(''); setBusy(true);
    try { await api('/teams', { method: 'POST', body: { name: name.trim() } }); toast.success('Team created'); onDone(); }
    catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
  }
  return (
    <Card><CardHeader title="Create a team" /><CardBody>
      <form onSubmit={submit} className="max-w-sm space-y-4" noValidate>
        <Input label="Team name" value={name} onChange={(e) => setName(e.target.value)} error={err} />
        <Button type="submit" loading={busy}>Create team</Button>
      </form>
    </CardBody></Card>
  );
}

function MyInvites({ onDone }: { onDone: () => void }) {
  const toast = useToast();
  const { data, reload } = useAsync(() => api<Invite[]>('/invites/mine'), []);
  if (!data || data.length === 0) return null;
  async function answer(id: string, a: 'accept' | 'decline') {
    try { await api(`/invites/${id}/${a}`, { method: 'POST' }); toast.success(a === 'accept' ? 'Joined the team' : 'Invite declined'); reload(); onDone(); }
    catch (x) { toast.error((x as Error).message); reload(); }
  }
  return (
    <Card><CardHeader title="Team invites" /><CardBody className="space-y-3">
      {data.map((i) => (
        <div key={i.id} className="flex flex-wrap items-center justify-between gap-3 rounded-ctl border border-border p-3">
          <div><p className="font-medium">{i.teamName}</p><p className="text-xs text-muted">Expires {fmtDateTime(i.expiresAt)}</p></div>
          <div className="flex gap-2">
            <Button size="sm" onClick={() => void answer(i.id, 'accept')}>Join</Button>
            <Button size="sm" variant="secondary" onClick={() => void answer(i.id, 'decline')}>Decline</Button>
          </div>
        </div>
      ))}
    </CardBody></Card>
  );
}

function TeamDetail({ teamId, onChanged }: { teamId: string; onChanged: () => void }) {
  const { user } = useAuth();
  const toast = useToast();
  const { data: team, error, loading, reload } = useAsync(() => api<TeamView>(`/teams/${teamId}`), [teamId]);
  const { data: pending, reload: reloadPending } = useAsync(
    () => (team && user && team.captainId === user.uid ? api<{ id: string; toName: string }[]>(`/teams/${teamId}/invites`) : Promise.resolve([])),
    [team?.captainId, team?.memberCount],
  );
  const [uid, setUid] = useState(''); const [invErr, setInvErr] = useState(''); const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<null | { title: string; body: string; run: () => Promise<void> }>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  if (loading && !team) return <CardSkeleton />;
  if (error || !team || !user) return <ErrorState body={error?.message} onRetry={reload} />;
  const isCaptain = team.captainId === user.uid;

  async function act(fn: () => Promise<unknown>, ok: string, leaves = false) {
    try { await fn(); toast.success(ok); if (leaves) onChanged(); reload(); reloadPending(); }
    catch (x) { toast.error((x as Error).message); }
  }
  async function invite(e: FormEvent) {
    e.preventDefault(); setInvErr('');
    if (!/^\d{6,14}$/.test(uid.trim())) { setInvErr('Enter a 6 to 14 digit Free Fire UID.'); return; }
    setBusy(true);
    try { await api(`/teams/${teamId}/invites`, { method: 'POST', body: { ffUid: uid.trim() } }); toast.success('Invite sent'); setUid(''); reloadPending(); }
    catch (x) { setInvErr((x as Error).message); } finally { setBusy(false); }
  }
  async function logo(f?: File) {
    if (!f) return;
    await act(async () => {
      const path = `teams/${teamId}/${Date.now()}.${extOf(f)}`;
      await uploadImage(path, f);
      await api(`/teams/${teamId}/logo`, { method: 'PUT', body: { path } });
    }, 'Logo updated');
    if (fileRef.current) fileRef.current.value = '';
  }

  return (
    <div className="space-y-4">
      <Card><CardBody className="flex flex-wrap items-center gap-4">
        <div className="relative">
          {team.logoURL ? <img src={team.logoURL} alt="" className="h-16 w-16 rounded-card object-cover" /> : <Users className="h-16 w-16 text-muted" aria-hidden />}
          {isCaptain && (<>
            <button onClick={() => fileRef.current?.click()} aria-label="Change logo" className="absolute -bottom-1 -right-1 rounded-full border border-border bg-surface-2 p-1.5"><Camera className="h-3.5 w-3.5" /></button>
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => void logo(e.target.files?.[0])} />
          </>)}
        </div>
        <div><p className="font-display text-xl font-semibold">{team.name}</p><p className="text-sm text-muted">{team.memberCount} of 4 players</p></div>
        {team.locked && <Badge tone="warning">Roster locked: registered for an event</Badge>}
      </CardBody></Card>

      <Card><CardHeader title="Players" /><CardBody className="space-y-2">
        {team.members.map((m) => (
          <div key={m.uid} className="flex items-center justify-between gap-3 rounded-ctl border border-border p-3">
            <div className="flex items-center gap-2"><span className="font-medium">{m.displayName}</span>
              {m.uid === team.captainId && <Badge tone="accent"><Crown className="mr-1 h-3 w-3" />Captain</Badge>}</div>
            <div className="flex gap-2">
              {isCaptain && m.uid !== user.uid && (<>
                <Button size="sm" variant="secondary" onClick={() => setConfirm({ title: `Make ${m.displayName} captain?`, body: 'You will no longer be able to manage the team.', run: () => act(() => api(`/teams/${teamId}/captain`, { method: 'POST', body: { userId: m.uid } }), 'Captain changed') })}>Make captain</Button>
                <Button size="sm" variant="ghost" aria-label={`Remove ${m.displayName}`} onClick={() => setConfirm({ title: `Remove ${m.displayName}?`, body: 'They will have to be invited again to rejoin.', run: () => act(() => api(`/teams/${teamId}/members/${m.uid}`, { method: 'DELETE' }), 'Player removed') })}><UserMinus className="h-4 w-4" /></Button>
              </>)}
            </div>
          </div>
        ))}
      </CardBody></Card>

      {isCaptain && team.memberCount < 4 && (
        <Card><CardHeader title="Invite a player" /><CardBody>
          <form onSubmit={invite} className="flex max-w-md flex-col gap-3 sm:flex-row sm:items-start" noValidate>
            <div className="flex-1"><Input label="Free Fire UID" inputMode="numeric" value={uid} onChange={(e) => setUid(e.target.value)} error={invErr} /></div>
            <Button type="submit" loading={busy} className="sm:mt-[26px]" disabled={team.locked}>Send invite</Button>
          </form>
          {pending && pending.length > 0 && <p className="mt-3 text-sm text-muted">Pending: {pending.map((p) => p.toName).join(', ')}</p>}
        </CardBody></Card>
      )}

      <div className="flex justify-end">
        {isCaptain && team.memberCount === 1
          ? <Button variant="danger" onClick={() => setConfirm({ title: 'Disband team?', body: 'The team and its name are released. This cannot be undone.', run: () => act(() => api(`/teams/${teamId}`, { method: 'DELETE' }), 'Team disbanded', true) })}>Disband team</Button>
          : !isCaptain && <Button variant="secondary" onClick={() => setConfirm({ title: 'Leave team?', body: 'You can rejoin only if the captain invites you again.', run: () => act(() => api(`/teams/${teamId}/members/${user.uid}`, { method: 'DELETE' }), 'You left the team', true) })}>Leave team</Button>}
      </div>
      {isCaptain && team.memberCount > 1 && <p className="text-right text-xs text-muted">To disband or leave as captain, remove the others or make someone else captain first.</p>}

      <ConfirmDialog open={!!confirm} onClose={() => setConfirm(null)} onConfirm={() => void confirm?.run()}
        title={confirm?.title ?? ''} body={confirm?.body ?? ''} confirmLabel="Confirm" danger />
    </div>
  );
}

export default function Teams() {
  const { profile, refreshProfile } = useAuth();
  return (
    <div className="space-y-4">
      <PageHeader title="My team" description="Create a team, invite players and pick a captain." />
      {!profile ? <CardSkeleton /> : profile.teamId
        ? <TeamDetail teamId={profile.teamId} onChanged={() => void refreshProfile()} />
        : (<>
            <EmptyState icon={Users} title="You are not in a team" body="Create one, or accept an invite below." />
            <MyInvites onDone={() => void refreshProfile()} />
            <CreateTeam onDone={() => void refreshProfile()} />
          </>)}
    </div>
  );
}
