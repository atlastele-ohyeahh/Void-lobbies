import { useState } from 'react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card, CardBody } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { CardSkeleton } from '@/components/ui/Skeleton';
import { EmptyState, ErrorState } from '@/components/ui/States';
import { useAsync } from '@/hooks/useAsync';
import { api } from '@/lib/api';
import { fmtDateTime } from '@/lib/format';

interface Log { id: string; actorName: string; action: string; summary: string; at: string }
export default function AdminLogs() {
  const first = useAsync(() => api<{ items: Log[]; nextCursor: string | null }>('/admin/logs'), []);
  const [extra, setExtra] = useState<Log[]>([]); const [cursor, setCursor] = useState<string | null | undefined>(undefined);
  const next = cursor === undefined ? first.data?.nextCursor ?? null : cursor;
  return (
    <div>
      <PageHeader title="Activity logs" description="Who did what, and when. Logs cannot be edited." />
      {first.loading ? <CardSkeleton /> : first.error ? <ErrorState body={first.error.message} onRetry={first.reload} />
        : !first.data || first.data.items.length === 0 ? <EmptyState title="No activity yet" />
        : <><Card><CardBody className="divide-y divide-border p-0 sm:p-0">{[...first.data.items, ...extra].map((l) => (
            <div key={l.id} className="px-4 py-3"><p className="text-sm"><span className="font-medium">{l.actorName}</span> <span className="text-muted">{l.summary}</span></p>
              <p className="text-xs text-muted">{l.action} · {fmtDateTime(l.at)}</p></div>))}</CardBody></Card>
          {next && <div className="mt-4 text-center"><Button variant="secondary" onClick={() => void api<{ items: Log[]; nextCursor: string | null }>(`/admin/logs?cursor=${next}`).then((r) => { setExtra((s) => [...s, ...r.items]); setCursor(r.nextCursor); })}>Load more</Button></div>}</>}
    </div>
  );
}
