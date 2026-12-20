import { Link } from 'react-router-dom';
import { Award, History, Megaphone, Bell } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card, CardBody } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { CardSkeleton } from '@/components/ui/Skeleton';
import { EmptyState, ErrorState } from '@/components/ui/States';
import { useAsync } from '@/hooks/useAsync';
import { api } from '@/lib/api';
import { fmtDateTime } from '@/lib/format';
import type { EventItem } from '@/lib/types';

export function Announcements() {
  const { data, error, loading, reload } = useAsync(() => api<{ id: string; title: string; body: string; type: string; tournamentId: string | null; publishedAt: string }[]>('/announcements', { auth: false }), []);
  return (<div><PageHeader title="Announcements" description="Tournament news, schedule changes and result updates." />
    {loading ? <CardSkeleton /> : error ? <ErrorState body={error.message} onRetry={reload} /> : !data?.length ? <EmptyState icon={Megaphone} title="No announcements" />
      : <div className="space-y-3">{data.map((a) => (<Card key={a.id}><CardBody className="space-y-2">
          <div className="flex items-center justify-between gap-2"><h2 className="text-base font-semibold">{a.title}</h2><Badge tone="accent">{a.type}</Badge></div>
          <p className="whitespace-pre-line text-sm">{a.body}</p><p className="text-xs text-muted">{fmtDateTime(a.publishedAt)}</p></CardBody></Card>))}</div>}</div>);
}

export function HistoryPage() {
  const { data, error, loading, reload } = useAsync(() => api<EventItem[]>('/dashboard/history', { auth: false }), []);
  return (<div><PageHeader title="History" description="Completed tournaments and scrims, with winners." />
    {loading ? <CardSkeleton /> : error ? <ErrorState body={error.message} onRetry={reload} /> : !data?.length ? <EmptyState icon={History} title="No completed events yet" />
      : <div className="space-y-3">{data.map((e) => (<Link key={e.id} to={`/${e.kind === 'scrim' ? 'scrims' : 'tournaments'}/${e.id}/results`} className="block"><Card className="hover:border-accent/60"><CardBody className="space-y-1">
          <div className="flex items-center justify-between gap-2"><p className="font-semibold">{e.name}</p><Badge>{e.kind}</Badge></div>
          <p className="text-xs text-muted">{fmtDateTime(e.startsAt)}</p>
          {e.winners ? <dl className="grid gap-1 pt-1 text-sm sm:grid-cols-3">
            <div><dt className="text-muted">Winner</dt><dd className="font-medium">{e.winners.first?.name ?? '–'}</dd></div>
            <div><dt className="text-muted">Runner-up</dt><dd className="font-medium">{e.winners.second?.name ?? '–'}</dd></div>
            <div><dt className="text-muted">MVP</dt><dd className="font-medium">{e.winners.mvp?.name ?? '–'}</dd></div></dl> : <p className="text-sm text-muted">No standings recorded.</p>}
        </CardBody></Card></Link>))}</div>}</div>);
}

interface Notif { id: string; title: string; body: string; link: string; readAt: string | null; createdAt: string }
export function Notifications() {
  const { data, error, loading, reload } = useAsync(() => api<{ unread: number; items: Notif[] }>('/notifications'), []);
  async function readAll() { await api('/notifications/read-all', { method: 'POST' }); reload(); }
  return (<div><PageHeader title="Notifications" actions={data && data.unread > 0 ? <Button variant="secondary" size="sm" onClick={() => void readAll()}>Mark all read</Button> : undefined} />
    {loading ? <CardSkeleton /> : error ? <ErrorState body={error.message} onRetry={reload} /> : !data?.items.length ? <EmptyState icon={Bell} title="Nothing new" body="Registration decisions, slots and results show up here." />
      : <div className="space-y-2">{data.items.map((n) => (<Link key={n.id} to={n.link} className="block"><Card className={n.readAt ? '' : 'border-accent/50'}><CardBody className="py-3">
          <p className="font-medium">{n.title}</p>{n.body && <p className="text-sm text-muted">{n.body}</p>}<p className="text-xs text-muted">{fmtDateTime(n.createdAt)}</p></CardBody></Card></Link>))}</div>}</div>);
}

export interface Cert { id: string; tournamentName: string; playerName: string; kind: 'winner' | 'runnerup' | 'mvp' | 'participant'; issuedAt: string }
const KIND: Record<Cert['kind'], string> = { winner: 'Winner', runnerup: 'Runner-up', mvp: 'Most Valuable Player', participant: 'Participant' };
export const certKind = (k: Cert['kind']) => KIND[k];

export function MyCertificates() {
  const { data, error, loading, reload } = useAsync(() => api<Cert[]>('/certificates/mine'), []);
  return (<div><PageHeader title="Certificates" />
    {loading ? <CardSkeleton /> : error ? <ErrorState body={error.message} onRetry={reload} /> : !data?.length ? <EmptyState icon={Award} title="No certificates yet" body="Certificates issued to you by admins appear here." />
      : <div className="space-y-2">{data.map((c) => (<Link key={c.id} to={`/certificates/${c.id}`}><Card className="hover:border-accent/60"><CardBody className="flex items-center justify-between py-3"><div><p className="font-medium">{KIND[c.kind]}</p><p className="text-sm text-muted">{c.tournamentName}</p></div><span className="text-sm text-accent">Open</span></CardBody></Card></Link>))}</div>}</div>);
}
