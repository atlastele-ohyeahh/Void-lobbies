import { Activity } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card, CardBody, CardHeader, StatCard } from '@/components/ui/Card';
import { EmptyState, ErrorState } from '@/components/ui/States';
import { useAsync } from '@/hooks/useAsync';
import { api } from '@/lib/api';
import { fmtDateTime } from '@/lib/format';

interface Overview { users: number; teams: number; tournaments: number; activeScrims: number; upcomingMatches: number; completedMatches: number; pendingRegistrations: number }
interface Log { id: string; actorName: string; summary: string; at: string }

export default function AdminOverview() {
  const o = useAsync(() => api<Overview>('/admin/overview'), []);
  const l = useAsync(() => api<{ items: Log[] }>('/admin/logs'), []);
  const s = o.data;
  const v = (n?: number) => (n === undefined ? '–' : n);
  return (
    <div>
      <PageHeader title="Admin overview" description="Operations at a glance." />
      {o.error ? <ErrorState body={o.error.message} onRetry={o.reload} /> : (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <StatCard label="Registered users" value={v(s?.users)} /><StatCard label="Teams" value={v(s?.teams)} />
          <StatCard label="Tournaments" value={v(s?.tournaments)} /><StatCard label="Active scrims" value={v(s?.activeScrims)} />
          <StatCard label="Upcoming matches" value={v(s?.upcomingMatches)} /><StatCard label="Completed matches" value={v(s?.completedMatches)} />
          <Link to="/admin/registrations" className="contents"><StatCard label="Pending registrations" value={v(s?.pendingRegistrations)} hint="Tap to review" /></Link>
        </div>)}
      <Card className="mt-6"><CardHeader title="Recent activity" action={<Link to="/admin/logs" className="text-sm text-accent">View all</Link>} />
        <CardBody>{!l.data || l.data.items.length === 0
          ? <EmptyState icon={Activity} title="No activity yet" body="Admin actions are recorded here with who did them and when." />
          : <ul className="space-y-2 text-sm">{l.data.items.slice(0, 8).map((x) => <li key={x.id}><span className="font-medium">{x.actorName}</span> <span className="text-muted">{x.summary}, {fmtDateTime(x.at)}</span></li>)}</ul>}</CardBody></Card>
    </div>
  );
}
