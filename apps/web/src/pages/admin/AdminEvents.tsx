import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card, CardBody } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { CardSkeleton } from '@/components/ui/Skeleton';
import { EmptyState, ErrorState } from '@/components/ui/States';
import { ConfirmDialog } from '@/components/ui/Dialog';
import { useToast } from '@/components/ui/Toast';
import { useAsync } from '@/hooks/useAsync';
import { api } from '@/lib/api';
import { STATUS_LABEL, STATUS_TONE, fmtDateTime } from '@/lib/format';
import type { EventItem } from '@/lib/types';

const NEXT: Record<string, { to: string; label: string; danger?: boolean }[]> = {
  draft: [{ to: 'registration_open', label: 'Open registration' }],
  registration_open: [{ to: 'registration_closed', label: 'Close registration' }, { to: 'live', label: 'Go live' }],
  registration_closed: [{ to: 'registration_open', label: 'Reopen' }, { to: 'live', label: 'Go live' }],
  live: [{ to: 'completed', label: 'Mark completed' }],
  completed: [], archived: [],
};

export default function AdminEvents({ kind }: { kind: 'tournament' | 'scrim' }) {
  const plural = kind === 'tournament' ? 'tournaments' : 'scrims';
  const toast = useToast();
  const { data, error, loading, reload } = useAsync(() => api<EventItem[]>(`/admin/tournaments?kind=${kind}`), [kind]);
  const [confirm, setConfirm] = useState<null | { id: string; to: string; label: string }>(null);

  async function setStatus(id: string, status: string) {
    try { await api(`/admin/tournaments/${id}/status`, { method: 'POST', body: { status } }); toast.success('Status updated'); reload(); }
    catch (x) { toast.error((x as Error).message); }
  }
  return (
    <div>
      <PageHeader title={kind === 'tournament' ? 'Tournaments' : 'Scrims'} description="Create events, open and close registration, and move them through their lifecycle."
        actions={<Link to={`/admin/${plural}/new`}><Button><Plus className="h-4 w-4" />New {kind}</Button></Link>} />
      {loading ? <CardSkeleton /> : error ? <ErrorState body={error.message} onRetry={reload} />
        : !data || data.length === 0 ? <EmptyState title={`No ${plural} yet`} body="Create the first one to start taking registrations." />
        : <div className="space-y-3">{data.map((e) => (
            <Card key={e.id}><CardBody className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2"><p className="truncate font-semibold">{e.name}</p><Badge tone={STATUS_TONE[e.status]}>{STATUS_LABEL[e.status]}</Badge></div>
                <p className="text-sm text-muted capitalize">{e.mode}, {e.registeredCount}/{e.maxParticipants} registered, starts {fmtDateTime(e.startsAt)}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {(NEXT[e.status] ?? []).map((n) => <Button key={n.to} size="sm" variant="secondary" onClick={() => setConfirm({ id: e.id, ...n })}>{n.label}</Button>)}
                {e.status !== 'archived' && <Link to={`/admin/${plural}/${e.id}`}><Button size="sm" variant="ghost">Edit</Button></Link>}
                {e.status !== 'archived' && <Button size="sm" variant="ghost" onClick={() => setConfirm({ id: e.id, to: 'archived', label: 'Archive' })}>Archive</Button>}
              </div>
            </CardBody></Card>))}</div>}
      <ConfirmDialog open={!!confirm} onClose={() => setConfirm(null)} onConfirm={() => confirm && void setStatus(confirm.id, confirm.to)}
        title={`${confirm?.label ?? ''}?`} body={confirm?.to === 'archived' ? 'Archived events are hidden from players and cannot be reopened. History is kept.' : 'Players will see this change straight away.'}
        confirmLabel={confirm?.label} danger={confirm?.to === 'archived'} />
    </div>
  );
}
