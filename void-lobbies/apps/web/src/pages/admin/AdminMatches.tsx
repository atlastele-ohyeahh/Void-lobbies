import { useState, type FormEvent } from 'react';
import { Plus } from 'lucide-react';
import { matchInputSchema } from '@void/shared';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card, CardBody } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input, Select } from '@/components/ui/Field';
import { CardSkeleton } from '@/components/ui/Skeleton';
import { EmptyState, ErrorState } from '@/components/ui/States';
import { Dialog, ConfirmDialog } from '@/components/ui/Dialog';
import { EventPicker } from '@/components/ui/EventPicker';
import { useToast } from '@/components/ui/Toast';
import { useAsync } from '@/hooks/useAsync';
import { api } from '@/lib/api';
import { fmtDateTime, fromLocalInput, toLocalInput } from '@/lib/format';
import type { EventItem, MatchItem } from '@/lib/types';

const NEXT: Record<string, { to: string; label: string }[]> = {
  scheduled: [{ to: 'live', label: 'Start' }, { to: 'cancelled', label: 'Cancel' }],
  room_published: [{ to: 'live', label: 'Start' }, { to: 'cancelled', label: 'Cancel' }],
  live: [{ to: 'completed', label: 'Mark completed' }, { to: 'cancelled', label: 'Cancel' }],
  completed: [], cancelled: [{ to: 'scheduled', label: 'Reschedule' }],
};

export default function AdminMatches() {
  const toast = useToast();
  const [eventId, setEventId] = useState(''); const [event, setEvent] = useState<EventItem>();
  const { data, error, loading, reload } = useAsync(() => (eventId ? api<MatchItem[]>(`/admin/matches?tournamentId=${eventId}`) : Promise.resolve([])), [eventId]);
  const [edit, setEdit] = useState<null | { id?: string; matchNumber: string; name: string; map: string; startsAt: string; lobby: string }>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirm, setConfirm] = useState<null | { id: string; to: string; label: string }>(null);

  function openNew() {
    const used = new Set((data ?? []).map((m) => m.matchNumber));
    let n = 1; while (used.has(n)) n++;
    setErrors({}); setEdit({ matchNumber: String(n), name: '', map: event?.maps[0] ?? '', startsAt: '', lobby: '' });
  }
  async function save(ev: FormEvent) {
    ev.preventDefault(); if (!edit) return;
    const payload = { tournamentId: eventId, matchNumber: Number(edit.matchNumber), ...(edit.name.trim() ? { name: edit.name.trim() } : {}), map: edit.map,
      startsAt: edit.startsAt ? fromLocalInput(edit.startsAt) : '', ...(edit.lobby.trim() ? { lobby: edit.lobby.trim() } : {}) };
    const r = matchInputSchema.safeParse(payload);
    if (!r.success) { const m: Record<string, string> = {}; r.error.issues.forEach((i) => { m[String(i.path[0])] ??= i.message; }); setErrors(m); return; }
    try {
      if (edit.id) await api(`/admin/matches/${edit.id}`, { method: 'PATCH', body: payload }); else await api('/admin/matches', { method: 'POST', body: payload });
      toast.success('Saved'); setEdit(null); reload();
    } catch (x) { setErrors({ matchNumber: (x as Error).message }); }
  }
  async function setStatus() {
    if (!confirm) return;
    try { await api(`/admin/matches/${confirm.id}/status`, { method: 'POST', body: { status: confirm.to } }); toast.success('Status updated'); reload(); }
    catch (x) { toast.error((x as Error).message); }
  }

  return (
    <div>
      <PageHeader title="Matches" description="Schedule matches, pick maps and move them through their lifecycle."
        actions={<Button disabled={!event} onClick={openNew}><Plus className="h-4 w-4" />New match</Button>} />
      <div className="mb-4 max-w-md"><EventPicker value={eventId} onChange={(id, e) => { setEventId(id); setEvent(e); }} /></div>
      {loading ? <CardSkeleton /> : error ? <ErrorState body={error.message} onRetry={reload} />
        : !data || data.length === 0 ? <EmptyState title="No matches yet" body="Create the first match for this event." />
        : <div className="space-y-3">{data.map((m) => (
            <Card key={m.id}><CardBody className="flex flex-wrap items-center justify-between gap-3">
              <div><div className="flex items-center gap-2"><p className="font-semibold">{m.name}</p><Badge tone={m.status === 'live' ? 'accent' : m.status === 'cancelled' ? 'danger' : 'neutral'}>{m.status.replace('_', ' ')}</Badge></div>
                <p className="text-sm text-muted">{m.map}{m.lobby ? `, lobby ${m.lobby}` : ''}, {fmtDateTime(m.startsAt)}</p></div>
              <div className="flex flex-wrap gap-2">
                {(NEXT[m.status] ?? []).map((n) => <Button key={n.to} size="sm" variant="secondary" onClick={() => setConfirm({ id: m.id, ...n })}>{n.label}</Button>)}
                {m.resultsStatus !== 'published' && m.status !== 'completed' && <Button size="sm" variant="ghost" onClick={() => { setErrors({}); setEdit({ id: m.id, matchNumber: String(m.matchNumber), name: m.name, map: m.map, startsAt: toLocalInput(m.startsAt), lobby: m.lobby ?? '' }); }}>Edit</Button>}
              </div>
            </CardBody></Card>))}</div>}
      <Dialog open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Edit match' : 'New match'}>
        {edit && <form onSubmit={save} noValidate className="space-y-3">
          <Input label="Match number" type="number" min={1} value={edit.matchNumber} onChange={(e) => setEdit({ ...edit, matchNumber: e.target.value })} error={errors.matchNumber} />
          <Input label="Name (optional)" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} error={errors.name} />
          <Select label="Map" value={edit.map} onChange={(e) => setEdit({ ...edit, map: e.target.value })} error={errors.map}>{event?.maps.map((m) => <option key={m}>{m}</option>)}</Select>
          <Input label="Start time" type="datetime-local" value={edit.startsAt} onChange={(e) => setEdit({ ...edit, startsAt: e.target.value })} error={errors.startsAt} />
          <Input label="Lobby (optional)" value={edit.lobby} onChange={(e) => setEdit({ ...edit, lobby: e.target.value })} hint="For example A or B when you run several lobbies." />
          <div className="flex justify-end gap-2 pt-2"><Button type="button" variant="secondary" onClick={() => setEdit(null)}>Cancel</Button><Button type="submit">Save</Button></div>
        </form>}
      </Dialog>
      <ConfirmDialog open={!!confirm} onClose={() => setConfirm(null)} onConfirm={() => void setStatus()} title={`${confirm?.label ?? ''} this match?`}
        body={confirm?.to === 'cancelled' ? 'Players will see it as cancelled and its room closes.' : 'Players see this change straight away.'} confirmLabel={confirm?.label} danger={confirm?.to === 'cancelled'} />
    </div>
  );
}
