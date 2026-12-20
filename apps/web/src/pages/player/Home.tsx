import { Link } from 'react-router-dom';
import { CalendarClock, Megaphone, Medal, Swords, Trophy } from 'lucide-react';
import { Card, CardBody, CardHeader, StatCard } from '@/components/ui/Card';
import { EmptyState, ErrorState } from '@/components/ui/States';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { CardSkeleton } from '@/components/ui/Skeleton';
import { useAuth } from '@/app/AuthProvider';
import { useAsync } from '@/hooks/useAsync';
import { useNow, countdown } from '@/hooks/useNow';
import { api } from '@/lib/api';
import { fmtDateTime } from '@/lib/format';
import type { EventItem, MatchItem } from '@/lib/types';

interface Dash {
  nextMatch: (MatchItem & { eventName: string; kind: string }) | null;
  recentResults: (MatchItem & { eventName: string })[];
  myRegistrations: { id: string; tournamentId: string; tournamentName: string; kind: string; status: string }[];
  upcomingTournaments: EventItem[]; upcomingScrims: EventItem[];
  announcements: { id: string; title: string; type: string; publishedAt: string }[];
  leaderboard: { rank: number; id: string; name: string; points: number }[];
}
const path = (kind: string, id: string) => `/${kind === 'scrim' ? 'scrims' : 'tournaments'}/${id}`;

function EventRow({ e }: { e: EventItem }) {
  return (<Link to={path(e.kind, e.id)} className="flex items-center justify-between gap-3 rounded-ctl border border-border p-3 hover:bg-surface-2">
    <div className="min-w-0"><p className="truncate font-medium">{e.name}</p><p className="text-xs text-muted capitalize">{e.mode}, starts {fmtDateTime(e.startsAt)}</p></div>
    <Badge tone="success">Open</Badge></Link>);
}

function SignedIn() {
  const { profile } = useAuth();
  const now = useNow();
  const { data, error, loading, reload } = useAsync(() => api<Dash>('/dashboard'), []);
  if (loading && !data) return <div className="grid gap-4 md:grid-cols-2"><CardSkeleton /><CardSkeleton /></div>;
  if (error || !data) return <ErrorState body={error?.message} onRetry={reload} />;
  const nm = data.nextMatch; const left = nm ? countdown(nm.startsAt, now) : null;
  return (
    <div className="space-y-6">
      <div><h1 className="text-2xl font-bold sm:text-3xl">Welcome back, {profile?.displayName ?? 'player'}</h1>
        <p className="mt-1 text-sm text-muted">Your next lobby, results and rankings in one place.</p></div>
      <Card><CardHeader title="Next match" /><CardBody>
        {nm ? (<div className="space-y-2">
          <Link to={`${path(nm.kind, nm.tournamentId)}/room`} className="block"><p className="font-semibold">{nm.name}, {nm.eventName}</p>
            <p className="text-sm text-muted">{nm.map}, {fmtDateTime(nm.startsAt)}</p></Link>
          {left && <p className="font-mono text-2xl tabular-nums">{left}</p>}
          {nm.roomAvailable && <Link to={`${path(nm.kind, nm.tournamentId)}/room`}><Button size="sm">Open match room</Button></Link>}
        </div>) : <EmptyState icon={CalendarClock} title="No match scheduled" body="Register for an event and your next match shows up here once you are approved."
          action={<Link to="/tournaments"><Button>Browse tournaments</Button></Link>} />}
      </CardBody></Card>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Matches" value={profile?.stats?.matches ?? '–'} />
        <StatCard label="Kills" value={profile?.stats?.kills ?? '–'} />
        <StatCard label="Points" value={profile?.stats?.points ?? '–'} />
        <StatCard label="Booyahs" value={profile?.stats?.wins ?? '–'} />
      </div>
      {data.myRegistrations.length > 0 && <Card><CardHeader title="Your registrations" /><CardBody className="space-y-2">{data.myRegistrations.map((r) => (
        <Link key={r.id} to={path(r.kind, r.tournamentId)} className="flex items-center justify-between rounded-ctl border border-border p-3 hover:bg-surface-2"><span className="font-medium">{r.tournamentName}</span>
          <Badge tone={r.status === 'approved' ? 'success' : 'warning'}>{r.status}</Badge></Link>))}</CardBody></Card>}
      <div className="grid gap-4 md:grid-cols-2">
        <Card><CardHeader title="Open tournaments" action={<Link to="/tournaments" className="text-sm text-accent">View all</Link>} /><CardBody className="space-y-2">
          {data.upcomingTournaments.length ? data.upcomingTournaments.map((e) => <EventRow key={e.id} e={e} />) : <EmptyState icon={Trophy} title="Nothing open yet" />}</CardBody></Card>
        <Card><CardHeader title="Open scrims" action={<Link to="/scrims" className="text-sm text-accent">View all</Link>} /><CardBody className="space-y-2">
          {data.upcomingScrims.length ? data.upcomingScrims.map((e) => <EventRow key={e.id} e={e} />) : <EmptyState icon={Swords} title="No scrims open" />}</CardBody></Card>
        <Card><CardHeader title="Recent results" /><CardBody className="space-y-2">
          {data.recentResults.length ? data.recentResults.map((m) => (<Link key={m.id} to={`${path('tournament', m.tournamentId)}/results`} className="block rounded-ctl border border-border p-3 hover:bg-surface-2"><p className="font-medium">{m.name}</p><p className="text-xs text-muted">{m.eventName}, {m.map}</p></Link>))
            : <EmptyState icon={Medal} title="No published results" body="Results appear after an admin publishes them." />}</CardBody></Card>
        <Card><CardHeader title="Announcements" action={<Link to="/announcements" className="text-sm text-accent">View all</Link>} /><CardBody className="space-y-2">
          {data.announcements.length ? data.announcements.map((a) => <div key={a.id} className="rounded-ctl border border-border p-3"><p className="font-medium">{a.title}</p><p className="text-xs text-muted capitalize">{a.type}, {fmtDateTime(a.publishedAt)}</p></div>) : <EmptyState icon={Megaphone} title="No announcements" />}</CardBody></Card>
      </div>
      <Card><CardHeader title="Top players, all time" action={<Link to="/rankings" className="text-sm text-accent">Rankings</Link>} /><CardBody>
        {data.leaderboard.length ? <ol className="space-y-1 text-sm">{data.leaderboard.map((r) => <li key={r.id} className="flex justify-between"><span>{r.rank}. {r.name}</span><span className="tabular-nums text-muted">{r.points} pts</span></li>)}</ol>
          : <p className="text-sm text-muted">Rankings appear after the first published results.</p>}</CardBody></Card>
    </div>
  );
}

export default function Home() {
  const { user, loading, configured } = useAuth();
  if (loading) return <CardSkeleton />;
  if (!user || !configured) return (
    <div className="space-y-6">
      <div><h1 className="text-2xl font-bold sm:text-3xl">VOID LOBBIES</h1><p className="mt-1 text-sm text-muted">Free Fire tournaments and scrims. Register, get your slot, join the lobby, climb the rankings.</p></div>
      <div className="flex flex-wrap gap-3">{configured ? <><Link to="/login"><Button>Sign in</Button></Link><Link to="/register"><Button variant="secondary">Create account</Button></Link></> : null}
        <Link to="/tournaments"><Button variant="secondary">Browse tournaments</Button></Link><Link to="/rankings"><Button variant="secondary">Rankings</Button></Link></div>
    </div>);
  return <SignedIn />;
}
