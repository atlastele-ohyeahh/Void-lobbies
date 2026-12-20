import { useState } from 'react';
import { Link, Outlet, useOutletContext, useParams } from 'react-router-dom';
import { KeyRound } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { RouteTabs } from '@/components/ui/Tabs';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Textarea } from '@/components/ui/Field';
import { CardSkeleton } from '@/components/ui/Skeleton';
import { EmptyState, ErrorState } from '@/components/ui/States';
import { ConfirmDialog, Dialog } from '@/components/ui/Dialog';
import { useToast } from '@/components/ui/Toast';
import { useAuth } from '@/app/AuthProvider';
import { useAsync } from '@/hooks/useAsync';
import { api } from '@/lib/api';
import { STATUS_LABEL, STATUS_TONE, fmtDateTime, timeLeft } from '@/lib/format';
import { MODE_TEAM_SIZE } from '@void/shared';
import type { EventItem, MatchItem, MyRegistration, TeamView } from '@/lib/types';
import { CopyField } from '@/components/ui/CopyField';
import { countdown, useNow } from '@/hooks/useNow';
import { RankTable, type RankRow } from '@/components/ui/RankTable';

export function EventShell({ kind }: { kind: 'tournament' | 'scrim' }) {
  const { id = '' } = useParams();
  const plural = kind === 'tournament' ? 'tournaments' : 'scrims';
  const base = `/${plural}/${id}`;
  const { data: event, error, loading, reload } = useAsync(() => api<EventItem>(`/tournaments/${id}`), [id]);
  if (loading && !event) return <CardSkeleton />;
  if (error || !event) return <ErrorState title="Could not load this event" body={error?.message} onRetry={reload} />;
  return (
    <div>
      <PageHeader title={event.name} crumbs={[{ label: kind === 'tournament' ? 'Tournaments' : 'Scrims', to: `/${plural}` }, { label: event.name }]}
        actions={<Badge tone={STATUS_TONE[event.status]}>{STATUS_LABEL[event.status]}</Badge>} />
      <RouteTabs tabs={[
        { to: base, label: 'Overview', end: true }, { to: `${base}/participants`, label: 'Participants' },
        { to: `${base}/slots`, label: 'Slots' }, { to: `${base}/room`, label: 'Match room' },
        { to: `${base}/standings`, label: 'Standings' }, { to: `${base}/results`, label: 'Results' },
      ]} />
      <div className="pt-6"><Outlet context={{ event, reloadEvent: reload }} /></div>
    </div>
  );
}
type Ctx = { event: EventItem; reloadEvent: () => void };
const useEvent = () => useOutletContext<Ctx>();

function RegisterDialog({ event, open, onClose, onDone }: { event: EventItem; open: boolean; onClose: () => void; onDone: () => void }) {
  const { profile, user } = useAuth();
  const toast = useToast();
  const size = MODE_TEAM_SIZE[event.mode];
  const needsTeam = event.mode !== 'solo';
  const { data: team, loading } = useAsync(() => (open && needsTeam && profile?.teamId ? api<TeamView>(`/teams/${profile.teamId}`) : Promise.resolve(null)), [open, profile?.teamId]);
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const isCaptain = team && user && team.captainId === user.uid;
  const chosen = team && team.memberCount === size ? team.members.map((m) => m.uid) : picked;

  async function submit() {
    setBusy(true); setErr('');
    try {
      await api(`/tournaments/${event.id}/registrations`, { method: 'POST', body: needsTeam ? { teamId: team!.id, participantUids: chosen } : {} });
      toast.success('Registered. An admin will review your registration.'); onDone(); onClose();
    } catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
  }
  const ready = !needsTeam || (isCaptain && chosen.length === size);

  return (
    <Dialog open={open} onClose={onClose} title={`Register for ${event.name}`}>
      {!needsTeam && <p className="text-sm text-muted">You will be registered as a solo player. An admin reviews every registration.</p>}
      {needsTeam && loading && <CardSkeleton />}
      {needsTeam && !loading && !team && <p className="text-sm text-muted">This is a {event.mode} event. <Link to="/teams" className="text-accent">Create or join a team</Link> first. The captain registers the team.</p>}
      {needsTeam && team && !isCaptain && <p className="text-sm text-muted">Only your team captain can register the team.</p>}
      {needsTeam && team && isCaptain && team.memberCount < size && <p className="text-sm text-muted">{event.mode === 'duo' ? 'Duo' : 'Squad'} events need {size} players. Your team has {team.memberCount}. <Link to="/teams" className="text-accent">Invite more players</Link>.</p>}
      {needsTeam && team && isCaptain && team.memberCount > size && (
        <fieldset className="space-y-2"><legend className="mb-2 text-sm text-muted">Choose exactly {size} players</legend>
          {team.members.map((m) => (
            <label key={m.uid} className="flex items-center gap-3 rounded-ctl border border-border p-3 text-sm">
              <input type="checkbox" checked={picked.includes(m.uid)} onChange={(e) => setPicked((s) => e.target.checked ? [...s, m.uid] : s.filter((x) => x !== m.uid))} />
              {m.displayName}
            </label>))}
        </fieldset>)}
      {needsTeam && team && isCaptain && team.memberCount === size && <p className="text-sm text-muted">Registering {team.name}: {team.members.map((m) => m.displayName).join(', ')}.</p>}
      {err && <p role="alert" className="mt-3 text-sm text-danger">{err}</p>}
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button onClick={() => void submit()} loading={busy} disabled={!ready}>Register</Button>
      </div>
    </Dialog>
  );
}

export function Overview() {
  const { event, reloadEvent } = useEvent();
  const { user } = useAuth();
  const toast = useToast();
  const [open, setOpen] = useState(false); const [cancel, setCancel] = useState(false);
  const { data: mine, reload } = useAsync(() => (user ? api<MyRegistration[]>('/registrations/mine') : Promise.resolve([])), [user?.uid]);
  const reg = mine?.find((r) => r.tournamentId === event.id && ['pending', 'approved', 'rejected'].includes(r.status));
  const closes = timeLeft(event.registrationClosesAt);
  const canRegister = event.status === 'registration_open' && !!closes && new Date(event.registrationOpensAt) <= new Date() && event.registeredCount < event.maxParticipants;

  async function doCancel() {
    try { await api(`/registrations/${reg!.id}`, { method: 'DELETE' }); toast.success('Registration cancelled'); reload(); reloadEvent(); }
    catch (x) { toast.error((x as Error).message); }
  }

  return (
    <div className="space-y-4">
      {event.bannerURL && <img src={event.bannerURL} alt="" className="max-h-64 w-full rounded-card object-cover" />}
      <Card><CardHeader title="Registration" /><CardBody className="space-y-3">
        <p className="text-sm text-muted">{event.registeredCount} of {event.maxParticipants} registered. Opens {fmtDateTime(event.registrationOpensAt)}, closes {fmtDateTime(event.registrationClosesAt)}{closes && event.status === 'registration_open' ? ` (in ${closes})` : ''}.</p>
        {!user ? <Link to="/login"><Button>Sign in to register</Button></Link>
          : reg ? (<div className="flex flex-wrap items-center gap-3">
              <Badge tone={reg.status === 'approved' ? 'success' : reg.status === 'rejected' ? 'danger' : 'warning'}>
                {reg.status === 'pending' ? 'Pending review' : reg.status === 'approved' ? 'Approved' : 'Rejected'}</Badge>
              {reg.teamName && <span className="text-sm text-muted">as {reg.teamName}</span>}
              {reg.status !== 'rejected' && user.uid === reg.captainId && <Button variant="secondary" size="sm" onClick={() => setCancel(true)}>Cancel registration</Button>}
            </div>)
          : canRegister ? <Button onClick={() => setOpen(true)}>Register</Button>
          : <p className="text-sm text-muted">{event.status === 'registration_open' ? 'Registration is full or outside its window.' : 'Registration is not open.'}</p>}
      </CardBody></Card>
      <Card><CardHeader title="Details" /><CardBody className="space-y-3 text-sm">
        {event.description && <p className="whitespace-pre-line">{event.description}</p>}
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div><dt className="text-muted">Mode</dt><dd className="font-medium capitalize">{event.mode}</dd></div>
          <div><dt className="text-muted">Matches</dt><dd className="font-medium">{event.matchCount}</dd></div>
          <div><dt className="text-muted">Starts</dt><dd className="font-medium">{fmtDateTime(event.startsAt)}</dd></div>
          <div><dt className="text-muted">Maps</dt><dd className="font-medium">{event.maps.join(', ')}</dd></div>
        </dl>
      </CardBody></Card>
      <RegisterDialog event={event} open={open} onClose={() => setOpen(false)} onDone={() => { reload(); reloadEvent(); }} />
      <ConfirmDialog open={cancel} onClose={() => setCancel(false)} onConfirm={() => void doCancel()} title="Cancel registration?"
        body="Your spot is released and your team roster is unlocked." confirmLabel="Cancel registration" danger />
    </div>
  );
}

export function Participants() {
  const { event } = useEvent();
  const { data, error, loading, reload } = useAsync(() => api<{ id: string; teamName: string; players: string[] }[]>(`/tournaments/${event.id}/participants`), [event.id]);
  if (loading) return <CardSkeleton />;
  if (error) return <ErrorState body={error.message} onRetry={reload} />;
  if (!data || data.length === 0) return <EmptyState title="No approved participants yet" body="Approved teams and players appear here." />;
  return (
    <Card><CardBody className="divide-y divide-border p-0 sm:p-0">
      {data.map((p, i) => (
        <div key={p.id} className="flex items-start gap-3 px-4 py-3">
          <span className="w-6 text-sm text-muted tabular-nums">{i + 1}</span>
          <div><p className="font-medium">{p.teamName}</p><p className="text-sm text-muted">{p.players.join(', ')}</p></div>
        </div>))}
    </CardBody></Card>
  );
}

interface SlotRow { slotNumber: number; status: string; teamName: string | null; captainName: string | null; players: string[] }
export function Slots() {
  const { event } = useEvent();
  const [q, setQ] = useState('');
  const { data, error, loading, reload } = useAsync(() => api<{ slots: SlotRow[]; mine: number | null; total: number }>(`/tournaments/${event.id}/slots`), [event.id]);
  if (loading) return <CardSkeleton />;
  if (error) return <ErrorState body={error.message} onRetry={reload} />;
  if (!data || data.slots.length === 0) return <EmptyState title="Slots not assigned yet" body="Slots appear here once an admin assigns them." />;
  const term = q.trim().toLowerCase();
  const rows = data.slots.filter((s) => !term || [s.teamName, s.captainName, ...s.players].some((x) => x?.toLowerCase().includes(term)));
  const taken = data.slots.filter((s) => s.status === 'occupied').length;
  return (
    <div className="space-y-4">
      {data.mine && <div className="rounded-card border border-accent/50 bg-accent/10 px-4 py-3 text-sm">Your slot is <span className="font-display text-lg font-bold">#{data.mine}</span></div>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <input aria-label="Search slots" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search team or player"
          className="h-11 w-full rounded-ctl border border-border bg-surface px-3 text-sm placeholder:text-muted sm:w-72" />
        <p className="text-sm text-muted">{taken} occupied, {data.slots.length - taken} available</p>
      </div>
      {rows.length === 0 ? <EmptyState title="No match" body="Try a different name." /> : (
        <Card><CardBody className="divide-y divide-border p-0 sm:p-0">
          {rows.map((s) => (
            <div key={s.slotNumber} className={`flex items-start gap-3 px-4 py-3 ${s.slotNumber === data.mine ? 'bg-accent/10' : ''}`}>
              <span className="w-8 font-mono text-sm text-muted tabular-nums">#{s.slotNumber}</span>
              {s.status === 'occupied'
                ? <div><p className="font-medium">{s.teamName}</p><p className="text-sm text-muted">Captain {s.captainName}. {s.players.join(', ')}</p></div>
                : <span className="text-sm text-muted">Available</span>}
            </div>))}
        </CardBody></Card>)}
    </div>
  );
}


const MATCH_TONE: Record<string, 'neutral' | 'accent' | 'success' | 'warning' | 'danger'> = {
  scheduled: 'neutral', room_published: 'success', live: 'accent', completed: 'neutral', cancelled: 'danger',
};
const MATCH_LABEL: Record<string, string> = { scheduled: 'Scheduled', room_published: 'Room open', live: 'Live', completed: 'Completed', cancelled: 'Cancelled' };

function RoomCard({ m }: { m: MatchItem }) {
  const now = useNow();
  const toast = useToast();
  const [creds, setCreds] = useState<{ roomId: string; roomPassword: string } | null>(null);
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const left = countdown(m.startsAt, now);
  const closed = m.status === 'completed' || m.status === 'cancelled';

  async function reveal() {
    setBusy(true); setErr('');
    try { setCreds(await api<{ roomId: string; roomPassword: string }>(`/matches/${m.id}/room`)); }
    catch (x) { setErr((x as Error).message); toast.error((x as Error).message); } finally { setBusy(false); }
  }
  return (
    <Card><CardBody className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><p className="font-semibold">{m.name}</p><p className="text-sm text-muted">{m.map}{m.lobby ? `, lobby ${m.lobby}` : ''}, {fmtDateTime(m.startsAt)}</p></div>
        <Badge tone={MATCH_TONE[m.status]}>{MATCH_LABEL[m.status]}</Badge>
      </div>
      {!closed && left && <p className="font-mono text-lg tabular-nums" aria-live="off">Starts in {left}</p>}
      {creds ? (
        <div className="grid gap-3 sm:grid-cols-2"><CopyField label="Room ID" value={creds.roomId} /><CopyField label="Room password" value={creds.roomPassword} /></div>
      ) : closed ? <p className="text-sm text-muted">This match is {m.status === 'cancelled' ? 'cancelled' : 'over'}.</p>
      : m.roomAvailable ? <Button onClick={() => void reveal()} loading={busy}><KeyRound className="h-4 w-4" />Show room details</Button>
      : <p className="text-sm text-muted">Room details are not published yet. They will appear here before the match.</p>}
      {err && <p role="alert" className="text-sm text-danger">{err}</p>}
    </CardBody></Card>
  );
}

export function MatchRoom() {
  const { event } = useEvent();
  const { data, error, loading, reload } = useAsync(() => api<MatchItem[]>(`/tournaments/${event.id}/matches`), [event.id]);
  if (loading) return <CardSkeleton />;
  if (error) return <ErrorState body={error.message} onRetry={reload} />;
  if (!data || data.length === 0) return <EmptyState icon={KeyRound} title="No matches scheduled yet" body="Matches and their room details appear here. Room details are shown only to approved participants." />;
  return <div className="space-y-4">{data.map((m) => <RoomCard key={m.id} m={m} />)}</div>;
}


interface ResultsView {
  match: { name: string; map: string }; mvp: { name: string; kills: number; teamName: string } | null;
  entries: { registrationId: string; teamName: string; placement: number; teamKills: number; killPoints: number; placementPoints: number; bonusPoints: number; totalPoints: number;
    players: { uid: string; name: string; kills: number; points: number; isMvp: boolean }[] }[];
}
function ResultCard({ m }: { m: MatchItem }) {
  const [open, setOpen] = useState(false);
  const [dispute, setDispute] = useState(false); const [msg, setMsg] = useState(''); const [dErr, setDErr] = useState(''); const toast = useToast();
  async function sendDispute() {
    if (msg.trim().length < 10) { setDErr('Describe the problem in at least 10 characters.'); return; }
    try { await api(`/matches/${m.id}/disputes`, { method: 'POST', body: { message: msg.trim() } }); toast.success('Sent to the admins'); setDispute(false); setMsg(''); setDErr(''); }
    catch (x) { setDErr((x as Error).message); }
  }
  const { data, error, loading, reload } = useAsync(() => (open ? api<ResultsView>(`/matches/${m.id}/results`) : Promise.resolve(null)), [open, m.id]);
  return (
    <Card><CardBody className="space-y-3">
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center justify-between text-left">
        <span><span className="font-semibold">{m.name}</span><span className="ml-2 text-sm text-muted">{m.map}</span></span>
        <span className="text-sm text-accent">{open ? 'Hide' : 'View results'}</span>
      </button>
      {open && (loading ? <CardSkeleton /> : error ? <ErrorState body={error.message} onRetry={reload} /> : data && (
        <div className="space-y-4">
          {data.mvp && <p className="text-sm">MVP: <span className="font-semibold">{data.mvp.name}</span> <span className="text-muted">({data.mvp.kills} kills, {data.mvp.teamName})</span></p>}
          <div className="overflow-x-auto"><table className="w-full min-w-[30rem] text-sm">
            <thead><tr className="text-left text-muted"><th className="py-1">#</th><th>Team</th><th className="text-right">Kills</th><th className="text-right">Kill pts</th><th className="text-right">Place pts</th><th className="text-right">Bonus</th><th className="text-right">Total</th></tr></thead>
            <tbody>{data.entries.map((e) => (<tr key={e.registrationId} className="border-t border-border align-top"><td className="py-1.5">{e.placement}</td>
              <td><p>{e.teamName}</p><p className="text-xs text-muted">{e.players.map((p) => `${p.name} ${p.kills}${p.isMvp ? ' (MVP)' : ''}`).join(', ')}</p></td>
              <td className="text-right tabular-nums">{e.teamKills}</td><td className="text-right tabular-nums">{e.killPoints}</td><td className="text-right tabular-nums">{e.placementPoints}</td><td className="text-right tabular-nums">{e.bonusPoints}</td><td className="text-right font-semibold tabular-nums">{e.totalPoints}</td></tr>))}</tbody></table></div>
          <Button variant="ghost" size="sm" onClick={() => setDispute(true)}>Report a problem with these results</Button>
          <Dialog open={dispute} onClose={() => setDispute(false)} title="Report a problem">
            <Textarea label="What looks wrong?" rows={4} value={msg} maxLength={1000} onChange={(e) => setMsg(e.target.value)} error={dErr} />
            <div className="mt-4 flex justify-end gap-2"><Button variant="secondary" onClick={() => setDispute(false)}>Cancel</Button><Button onClick={() => void sendDispute()}>Send</Button></div>
          </Dialog>
        </div>))}
    </CardBody></Card>
  );
}
export function Results() {
  const { event } = useEvent();
  const { data, error, loading, reload } = useAsync(() => api<MatchItem[]>(`/tournaments/${event.id}/matches`), [event.id]);
  if (loading) return <CardSkeleton />;
  if (error) return <ErrorState body={error.message} onRetry={reload} />;
  const done = (data ?? []).filter((m) => m.resultsStatus === 'published');
  if (done.length === 0) return <EmptyState title="No published results yet" body="Official results appear here after an admin publishes them." />;
  return <div className="space-y-3">{done.map((m) => <ResultCard key={m.id} m={m} />)}</div>;
}

export function Standings() {
  const { event } = useEvent();
  const [view, setView] = useState<'overall' | 'match' | 'map'>('overall');
  const [matchId, setMatchId] = useState(''); const [map, setMap] = useState('');
  const matches = useAsync(() => api<MatchItem[]>(`/tournaments/${event.id}/matches`), [event.id]);
  const published = (matches.data ?? []).filter((m) => m.resultsStatus === 'published');
  const ready = view === 'overall' || (view === 'match' && !!matchId) || (view === 'map' && !!map);
  const { data, error, loading, reload } = useAsync(() => {
    if (!ready) return Promise.resolve(null);
    const p = new URLSearchParams({ view }); if (view === 'match') p.set('matchId', matchId); if (view === 'map') p.set('map', map);
    return api<{ maps: string[]; rows: RankRow[] }>(`/tournaments/${event.id}/standings?${p}`, { auth: false });
  }, [event.id, view, matchId, map]);
  const sel = 'h-10 rounded-ctl border border-border bg-surface px-3 text-sm';
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <select aria-label="Standings view" value={view} onChange={(e) => setView(e.target.value as typeof view)} className={sel}>
          <option value="overall">Overall</option><option value="match">By match</option><option value="map">By map</option>
        </select>
        {view === 'match' && (<select aria-label="Match" value={matchId} onChange={(e) => setMatchId(e.target.value)} className={sel}>
          <option value="">Choose a match</option>{published.map((m) => <option key={m.id} value={m.id}>{m.name} ({m.map})</option>)}</select>)}
        {view === 'map' && (<select aria-label="Map" value={map} onChange={(e) => setMap(e.target.value)} className={sel}>
          <option value="">Choose a map</option>{event.maps.map((m) => <option key={m}>{m}</option>)}</select>)}
      </div>
      {!ready ? <EmptyState title={view === 'match' ? 'Choose a match' : 'Choose a map'} />
        : loading ? <CardSkeleton /> : error ? <ErrorState body={error.message} onRetry={reload} />
        : !data || data.rows.length === 0 ? <EmptyState title="No published results yet" body="Standings appear after the first official results are published." />
        : <RankTable rows={data.rows} />}
    </div>
  );
}
