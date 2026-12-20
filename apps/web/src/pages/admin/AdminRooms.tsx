import { useState, type FormEvent } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { roomInputSchema } from '@void/shared';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card, CardBody } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Field';
import { CardSkeleton } from '@/components/ui/Skeleton';
import { EmptyState, ErrorState } from '@/components/ui/States';
import { Dialog, ConfirmDialog } from '@/components/ui/Dialog';
import { EventPicker } from '@/components/ui/EventPicker';
import { useToast } from '@/components/ui/Toast';
import { useAsync } from '@/hooks/useAsync';
import { api } from '@/lib/api';
import { fmtDateTime, fromLocalInput, toLocalInput } from '@/lib/format';
import type { MatchItem } from '@/lib/types';

type AdminMatch = MatchItem & { hasRoom: boolean; roomPublished: boolean; roomPublishAt: string | null };
interface Room { roomId: string; roomPassword: string; publishAt: string | null; published: boolean }

export default function AdminRooms() {
  const toast = useToast();
  const [eventId, setEventId] = useState('');
  const { data, error, loading, reload } = useAsync(() => (eventId ? api<AdminMatch[]>(`/admin/matches?tournamentId=${eventId}`) : Promise.resolve([])), [eventId]);
  const [edit, setEdit] = useState<null | { match: AdminMatch; roomId: string; roomPassword: string; publishAt: string }>(null);
  const [errors, setErrors] = useState<Record<string, string>>({}); const [show, setShow] = useState(false); const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<null | { m: AdminMatch; kind: 'publish' | 'hide' }>(null);

  async function open(m: AdminMatch) {
    setErrors({}); setShow(false);
    let r: Room | null = null;
    try { r = await api<Room | null>(`/admin/matches/${m.id}/room`); } catch (x) { toast.error((x as Error).message); return; }
    setEdit({ match: m, roomId: r?.roomId ?? '', roomPassword: r?.roomPassword ?? '', publishAt: r?.publishAt ? toLocalInput(r.publishAt) : '' });
  }
  async function save(ev: FormEvent) {
    ev.preventDefault(); if (!edit) return;
    const payload = { roomId: edit.roomId, roomPassword: edit.roomPassword, publishAt: edit.publishAt ? fromLocalInput(edit.publishAt) : null };
    const r = roomInputSchema.safeParse(payload);
    if (!r.success) { const m: Record<string, string> = {}; r.error.issues.forEach((i) => { m[String(i.path[0])] ??= i.message; }); setErrors(m); return; }
    setBusy(true);
    try { await api(`/admin/matches/${edit.match.id}/room`, { method: 'PUT', body: payload }); toast.success('Room saved'); setEdit(null); reload(); }
    catch (x) { setErrors({ roomId: (x as Error).message }); } finally { setBusy(false); }
  }
  async function toggle() {
    if (!confirm) return;
    try { await api(`/admin/matches/${confirm.m.id}/room/${confirm.kind}`, { method: 'POST' }); toast.success(confirm.kind === 'publish' ? 'Published to approved participants' : 'Hidden'); reload(); }
    catch (x) { toast.error((x as Error).message); }
  }

  return (
    <div>
      <PageHeader title="Rooms" description="Add room credentials, then publish them to approved participants. Credentials never appear in public data." />
      <div className="mb-4 max-w-md"><EventPicker value={eventId} onChange={setEventId} /></div>
      {loading ? <CardSkeleton /> : error ? <ErrorState body={error.message} onRetry={reload} />
        : !data || data.length === 0 ? <EmptyState title="No matches" body="Create matches first, then add their rooms." />
        : <div className="space-y-3">{data.map((m) => (
            <Card key={m.id}><CardBody className="flex flex-wrap items-center justify-between gap-3">
              <div><p className="font-semibold">{m.name}</p><p className="text-sm text-muted">{m.map}, {fmtDateTime(m.startsAt)}</p>
                <div className="mt-1 flex gap-2">
                  <Badge tone={m.hasRoom ? 'neutral' : 'warning'}>{m.hasRoom ? 'Credentials saved' : 'No credentials'}</Badge>
                  {m.roomPublished ? <Badge tone="success">Published</Badge> : m.roomPublishAt ? <Badge tone="accent">Auto-publishes {fmtDateTime(m.roomPublishAt)}</Badge> : m.hasRoom ? <Badge>Hidden</Badge> : null}
                </div></div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" onClick={() => void open(m)}>{m.hasRoom ? 'Edit' : 'Add room'}</Button>
                {m.hasRoom && !m.roomPublished && <Button size="sm" onClick={() => setConfirm({ m, kind: 'publish' })}>Publish now</Button>}
                {(m.roomPublished || m.roomPublishAt) && <Button size="sm" variant="ghost" onClick={() => setConfirm({ m, kind: 'hide' })}>Hide</Button>}
              </div>
            </CardBody></Card>))}</div>}
      <Dialog open={!!edit} onClose={() => setEdit(null)} title={`Room for ${edit?.match.name ?? ''}`}>
        {edit && <form onSubmit={save} noValidate className="space-y-3">
          <Input label="Room ID" value={edit.roomId} autoComplete="off" onChange={(e) => setEdit({ ...edit, roomId: e.target.value })} error={errors.roomId} />
          <div className="relative"><Input label="Room password" type={show ? 'text' : 'password'} autoComplete="off" value={edit.roomPassword} onChange={(e) => setEdit({ ...edit, roomPassword: e.target.value })} error={errors.roomPassword} />
            <button type="button" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow((s) => !s)} className="absolute right-2 top-8 rounded p-1.5 text-muted">{show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button></div>
          <Input label="Auto-publish at (optional)" type="datetime-local" value={edit.publishAt} onChange={(e) => setEdit({ ...edit, publishAt: e.target.value })} hint="Leave empty to publish manually." />
          <div className="flex justify-end gap-2 pt-2"><Button type="button" variant="secondary" onClick={() => setEdit(null)}>Cancel</Button><Button type="submit" loading={busy}>Save</Button></div>
        </form>}
      </Dialog>
      <ConfirmDialog open={!!confirm} onClose={() => setConfirm(null)} onConfirm={() => void toggle()}
        title={confirm?.kind === 'publish' ? 'Publish room details?' : 'Hide room details?'}
        body={confirm?.kind === 'publish' ? 'Approved participants of this event can now see the room ID and password.' : 'Players lose access immediately. Any scheduled auto-publish is cancelled.'}
        confirmLabel={confirm?.kind === 'publish' ? 'Publish' : 'Hide'} danger={confirm?.kind === 'hide'} />
    </div>
  );
}
