import { useState } from 'react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card, CardBody } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Field';
import { CardSkeleton } from '@/components/ui/Skeleton';
import { EmptyState, ErrorState } from '@/components/ui/States';
import { Dialog, ConfirmDialog } from '@/components/ui/Dialog';
import { EventPicker } from '@/components/ui/EventPicker';
import { useToast } from '@/components/ui/Toast';
import { useAsync } from '@/hooks/useAsync';
import { api } from '@/lib/api';

interface Slot { slotNumber: number; status: string; teamName: string | null; captainName: string | null; players: { name: string }[] }
interface Reg { id: string; teamName: string | null; participants: { name: string }[]; slotNumber: number | null }

export default function AdminSlots() {
  const toast = useToast();
  const [eventId, setEventId] = useState('');
  const { data: slots, error, loading, reload } = useAsync(() => (eventId ? api<Slot[]>(`/admin/tournaments/${eventId}/slots`) : Promise.resolve([])), [eventId]);
  const { data: regs, reload: reloadRegs } = useAsync(
    () => (eventId ? api<{ items: Reg[] }>(`/admin/registrations?tournamentId=${eventId}&status=approved`).then((r) => r.items) : Promise.resolve([])), [eventId]);
  const [target, setTarget] = useState<Slot | null>(null);
  const [pick, setPick] = useState(''); const [clear, setClear] = useState<Slot | null>(null);
  const [auto, setAuto] = useState<null | 'sequential' | 'random'>(null);
  const unassigned = (regs ?? []).filter((r) => !r.slotNumber);
  const refresh = () => { reload(); reloadRegs(); };

  async function assign() {
    if (!target || !pick) return;
    try { await api(`/admin/tournaments/${eventId}/slots/${target.slotNumber}`, { method: 'PUT', body: { registrationId: pick } }); toast.success(`Slot ${target.slotNumber} assigned`); setTarget(null); setPick(''); refresh(); }
    catch (x) { toast.error((x as Error).message); refresh(); }
  }
  async function doClear() {
    if (!clear) return;
    try { await api(`/admin/tournaments/${eventId}/slots/${clear.slotNumber}`, { method: 'DELETE' }); toast.success('Slot cleared'); refresh(); }
    catch (x) { toast.error((x as Error).message); }
  }
  async function doAuto() {
    if (!auto) return;
    try { const r = await api<{ assigned: number; leftOver: number }>(`/admin/tournaments/${eventId}/slots/auto`, { method: 'POST', body: { mode: auto } });
      toast.success(`${r.assigned} assigned${r.leftOver ? `, ${r.leftOver} left without a slot (no free slots)` : ''}`); refresh(); }
    catch (x) { toast.error((x as Error).message); }
  }

  return (
    <div>
      <PageHeader title="Slots" description="Assign slots manually or fill them automatically. Only approved registrations can hold a slot." />
      <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
        <EventPicker value={eventId} onChange={setEventId} />
        <div className="flex gap-2">
          <Button variant="secondary" disabled={!unassigned.length} onClick={() => setAuto('sequential')}>Auto-fill in order</Button>
          <Button variant="secondary" disabled={!unassigned.length} onClick={() => setAuto('random')}>Auto-fill random</Button>
        </div>
      </div>
      <p className="mb-3 text-sm text-muted">{unassigned.length} approved without a slot.</p>
      {loading ? <CardSkeleton /> : error ? <ErrorState body={error.message} onRetry={reload} />
        : !slots || slots.length === 0 ? <EmptyState title="No slots" body="Pick an event with a capacity set." />
        : <Card><CardBody className="divide-y divide-border p-0 sm:p-0">{slots.map((s) => (
            <div key={s.slotNumber} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="flex items-start gap-3"><span className="w-8 font-mono text-sm text-muted tabular-nums">#{s.slotNumber}</span>
                {s.status === 'occupied' ? <div><p className="font-medium">{s.teamName}</p><p className="text-sm text-muted">{s.players.map((p) => p.name).join(', ')}</p></div> : <span className="text-sm text-muted">Available</span>}</div>
              <div className="flex gap-2">
                <Button size="sm" variant="secondary" onClick={() => { setTarget(s); setPick(''); }}>{s.status === 'occupied' ? 'Change' : 'Assign'}</Button>
                {s.status === 'occupied' && <Button size="sm" variant="ghost" onClick={() => setClear(s)}>Remove</Button>}
              </div>
            </div>))}</CardBody></Card>}
      <Dialog open={!!target} onClose={() => setTarget(null)} title={`Slot ${target?.slotNumber ?? ''}`}>
        <Select label="Registration" value={pick} onChange={(e) => setPick(e.target.value)}>
          <option value="">Choose…</option>
          {(regs ?? []).filter((r) => !r.slotNumber).map((r) => <option key={r.id} value={r.id}>{r.teamName ?? r.participants[0]?.name}</option>)}
        </Select>
        <p className="mt-2 text-xs text-muted">Only approved registrations without a slot are listed. To move a team that already has a slot, remove its slot first.</p>
        <div className="mt-4 flex justify-end gap-2"><Button variant="secondary" onClick={() => setTarget(null)}>Cancel</Button><Button disabled={!pick} onClick={() => void assign()}>Assign</Button></div>
      </Dialog>
      <ConfirmDialog open={!!clear} onClose={() => setClear(null)} onConfirm={() => void doClear()} title="Remove this slot assignment?" body="The team stays approved but will have no slot." confirmLabel="Remove" danger />
      <ConfirmDialog open={!!auto} onClose={() => setAuto(null)} onConfirm={() => void doAuto()} title="Auto-fill slots?" body={`${unassigned.length} approved registration(s) get free slots${auto === 'random' ? ' in random order' : ' in the order they registered'}. Existing assignments do not move.`} confirmLabel="Auto-fill" />
    </div>
  );
}
