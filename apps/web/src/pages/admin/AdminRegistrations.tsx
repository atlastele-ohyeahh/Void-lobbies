import { useEffect, useState } from 'react';
import { Download, Search } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card, CardBody } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Select, Textarea } from '@/components/ui/Field';
import { CardSkeleton } from '@/components/ui/Skeleton';
import { EmptyState, ErrorState } from '@/components/ui/States';
import { Dialog } from '@/components/ui/Dialog';
import { EventPicker } from '@/components/ui/EventPicker';
import { useToast } from '@/components/ui/Toast';
import { api, downloadFile } from '@/lib/api';
import { fmtDateTime } from '@/lib/format';

interface Reg {
  id: string; tournamentName: string; teamName: string | null; status: string; note: string | null; slotNumber: number | null; createdAt: string;
  participants: { uid: string; name: string; ffUid: string }[]; captainId: string;
}
const TONE: Record<string, 'warning' | 'success' | 'danger' | 'neutral'> = { pending: 'warning', approved: 'success', rejected: 'danger', cancelled: 'neutral' };

export default function AdminRegistrations() {
  const toast = useToast();
  const [eventId, setEventId] = useState('');
  const [status, setStatus] = useState('pending');
  const [q, setQ] = useState('');
  const [items, setItems] = useState<Reg[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true); const [error, setError] = useState<string | null>(null);
  const [act, setAct] = useState<null | { reg: Reg; kind: 'approve' | 'reject' | 'cancel' }>(null);
  const [note, setNote] = useState(''); const [busy, setBusy] = useState(false);
  const [tick, setTick] = useState(0);

  async function fetchPage(after: string | null) {
    const p = new URLSearchParams(); if (eventId) p.set('tournamentId', eventId); if (status) p.set('status', status); if (after) p.set('cursor', after);
    return api<{ items: Reg[]; nextCursor: string | null }>(`/admin/registrations?${p}`);
  }
  useEffect(() => {
    if (!eventId) return;
    let alive = true; setLoading(true); setError(null);
    fetchPage(null).then((r) => { if (alive) { setItems(r.items); setCursor(r.nextCursor); } })
      .catch((e: Error) => alive && setError(e.message)).finally(() => alive && setLoading(false));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventId, status, tick]);

  async function decide() {
    if (!act) return;
    setBusy(true);
    try { await api(`/admin/registrations/${act.reg.id}/${act.kind}`, { method: 'POST', body: note.trim() ? { note: note.trim() } : {} }); toast.success('Done'); setAct(null); setNote(''); setTick((t) => t + 1); }
    catch (x) { toast.error((x as Error).message); } finally { setBusy(false); }
  }
  const term = q.trim().toLowerCase();
  const rows = items.filter((r) => !term || [r.teamName, ...r.participants.flatMap((p) => [p.name, p.ffUid])].some((x) => x?.toLowerCase().includes(term)));

  return (
    <div>
      <PageHeader title="Registrations" description="Review, approve, reject or cancel registrations."
        actions={<Button variant="secondary" disabled={!eventId} onClick={() => void downloadFile(`/admin/registrations/export.csv?tournamentId=${eventId}`, 'registrations.csv').catch((x: Error) => toast.error(x.message))}><Download className="h-4 w-4" />Export CSV</Button>} />
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <EventPicker value={eventId} onChange={setEventId} />
        <Select label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All</option><option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Rejected</option><option value="cancelled">Cancelled</option>
        </Select>
        <label className="block space-y-1.5"><span className="text-sm font-medium">Search this page</span>
          <span className="relative block"><Search className="pointer-events-none absolute left-3 top-3 h-5 w-5 text-muted" aria-hidden />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Team, player or UID" className="h-11 w-full rounded-ctl border border-border bg-surface pl-10 pr-3 text-sm placeholder:text-muted" /></span></label>
      </div>
      {loading ? <CardSkeleton /> : error ? <ErrorState body={error} onRetry={() => setTick((t) => t + 1)} />
        : rows.length === 0 ? <EmptyState title="No registrations" body="Nothing matches these filters." />
        : <div className="space-y-3">{rows.map((r) => (
            <Card key={r.id}><CardBody className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2"><p className="font-semibold">{r.teamName ?? r.participants[0]?.name}</p><Badge tone={TONE[r.status]}>{r.status}</Badge>{r.slotNumber && <Badge tone="accent">Slot {r.slotNumber}</Badge>}</div>
                <p className="text-xs text-muted">{fmtDateTime(r.createdAt)}</p>
              </div>
              <ul className="grid gap-1 text-sm sm:grid-cols-2">{r.participants.map((p) => (
                <li key={p.uid}>{p.name}{p.uid === r.captainId ? ' (captain)' : ''} <span className="font-mono text-xs text-muted">{p.ffUid}</span></li>))}</ul>
              {r.note && <p className="text-sm text-muted">Note: {r.note}</p>}
              <div className="flex flex-wrap gap-2">
                {r.status === 'pending' && <><Button size="sm" onClick={() => setAct({ reg: r, kind: 'approve' })}>Approve</Button><Button size="sm" variant="secondary" onClick={() => setAct({ reg: r, kind: 'reject' })}>Reject</Button></>}
                {['pending', 'approved'].includes(r.status) && <Button size="sm" variant="ghost" onClick={() => setAct({ reg: r, kind: 'cancel' })}>Cancel</Button>}
              </div>
            </CardBody></Card>))}
          {cursor && <div className="text-center"><Button variant="secondary" onClick={() => void fetchPage(cursor).then((r) => { setItems((s) => [...s, ...r.items]); setCursor(r.nextCursor); })}>Load more</Button></div>}</div>}
      <Dialog open={!!act} onClose={() => setAct(null)} title={act ? `${act.kind[0]!.toUpperCase()}${act.kind.slice(1)} ${act.reg.teamName ?? act.reg.participants[0]?.name}?` : ''}>
        <Textarea label="Note (optional)" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} rows={3} />
        <div className="mt-4 flex justify-end gap-2"><Button variant="secondary" onClick={() => setAct(null)}>Back</Button>
          <Button loading={busy} variant={act?.kind === 'approve' ? 'primary' : 'danger'} onClick={() => void decide()}>Confirm</Button></div>
      </Dialog>
    </div>
  );
}
