import { useState } from 'react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card, CardBody } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Select, Textarea } from '@/components/ui/Field';
import { CardSkeleton } from '@/components/ui/Skeleton';
import { EmptyState, ErrorState } from '@/components/ui/States';
import { Dialog } from '@/components/ui/Dialog';
import { useToast } from '@/components/ui/Toast';
import { useAsync } from '@/hooks/useAsync';
import { api } from '@/lib/api';
import { fmtDateTime } from '@/lib/format';

interface D { id: string; matchName: string; raisedByName: string; message: string; status: string; resolution: string | null; createdAt: string }
export default function AdminDisputes() {
  const toast = useToast();
  const [status, setStatus] = useState('open');
  const { data, error, loading, reload } = useAsync(() => api<D[]>(`/admin/disputes${status ? `?status=${status}` : ''}`), [status]);
  const [act, setAct] = useState<null | { d: D; to: 'reviewing' | 'resolved' | 'rejected' }>(null); const [note, setNote] = useState('');
  async function submit() {
    if (!act) return;
    try { await api(`/admin/disputes/${act.d.id}`, { method: 'POST', body: { status: act.to, ...(note.trim() ? { resolution: note.trim() } : {}) } }); toast.success('Updated'); setAct(null); setNote(''); reload(); }
    catch (x) { toast.error((x as Error).message); }
  }
  return (
    <div>
      <PageHeader title="Disputes" description="Players can question published results. Correct results from the Results page, then resolve the dispute here." />
      <div className="mb-4 max-w-xs"><Select label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
        <option value="">All</option><option value="open">Open</option><option value="reviewing">Reviewing</option><option value="resolved">Resolved</option><option value="rejected">Rejected</option></Select></div>
      {loading ? <CardSkeleton /> : error ? <ErrorState body={error.message} onRetry={reload} /> : !data?.length ? <EmptyState title="No disputes" />
        : <div className="space-y-3">{data.map((d) => (<Card key={d.id}><CardBody className="space-y-2">
            <div className="flex items-center justify-between gap-2"><p className="font-semibold">{d.matchName}</p><Badge tone={d.status === 'open' ? 'warning' : d.status === 'resolved' ? 'success' : 'neutral'}>{d.status}</Badge></div>
            <p className="text-sm">{d.message}</p><p className="text-xs text-muted">{d.raisedByName}, {fmtDateTime(d.createdAt)}</p>
            {d.resolution && <p className="text-sm text-muted">Resolution: {d.resolution}</p>}
            {['open', 'reviewing'].includes(d.status) && <div className="flex flex-wrap gap-2">
              {d.status === 'open' && <Button size="sm" variant="secondary" onClick={() => setAct({ d, to: 'reviewing' })}>Start review</Button>}
              <Button size="sm" onClick={() => setAct({ d, to: 'resolved' })}>Resolve</Button><Button size="sm" variant="ghost" onClick={() => setAct({ d, to: 'rejected' })}>Reject</Button></div>}
          </CardBody></Card>))}</div>}
      <Dialog open={!!act} onClose={() => setAct(null)} title={act ? `${act.to === 'reviewing' ? 'Start review' : act.to === 'resolved' ? 'Resolve' : 'Reject'} dispute` : ''}>
        <Textarea label="Message to the player (optional)" rows={3} value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
        <div className="mt-4 flex justify-end gap-2"><Button variant="secondary" onClick={() => setAct(null)}>Back</Button><Button onClick={() => void submit()}>Confirm</Button></div>
      </Dialog>
    </div>
  );
}
