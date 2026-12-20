import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, Swords, Trophy } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { CardSkeleton } from '@/components/ui/Skeleton';
import { EmptyState, ErrorState } from '@/components/ui/States';
import { api } from '@/lib/api';
import { STATUS_LABEL, STATUS_TONE, fmtDateTime, timeLeft } from '@/lib/format';
import type { EventItem } from '@/lib/types';

const STATUSES = [['', 'All'], ['registration_open', 'Open'], ['live', 'Live'], ['completed', 'Completed']] as const;
const MODES = [['', 'All modes'], ['solo', 'Solo'], ['duo', 'Duo'], ['squad', 'Squad']] as const;

export function EventCard({ e }: { e: EventItem }) {
  const base = e.kind === 'tournament' ? 'tournaments' : 'scrims';
  const closes = e.status === 'registration_open' ? timeLeft(e.registrationClosesAt) : null;
  return (
    <Link to={`/${base}/${e.id}`} className="block">
      <Card className="overflow-hidden transition-colors hover:border-accent/60">
        {e.bannerURL
          ? <img src={e.bannerURL} alt="" loading="lazy" className="h-32 w-full object-cover" />
          : <div className="flex h-32 items-center justify-center bg-surface-2 text-muted">{e.kind === 'tournament' ? <Trophy className="h-8 w-8" /> : <Swords className="h-8 w-8" />}</div>}
        <div className="space-y-2 p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="truncate text-base font-semibold">{e.name}</h3>
            <Badge tone={STATUS_TONE[e.status]}>{STATUS_LABEL[e.status]}</Badge>
          </div>
          <p className="text-sm text-muted">{e.mode[0]!.toUpperCase() + e.mode.slice(1)}, {e.matchCount} {e.matchCount === 1 ? 'match' : 'matches'}, starts {fmtDateTime(e.startsAt)}</p>
          <p className="text-sm">{e.registeredCount} of {e.maxParticipants} registered{closes ? `, closes in ${closes}` : ''}</p>
        </div>
      </Card>
    </Link>
  );
}

export default function EventList({ kind }: { kind: 'tournament' | 'scrim' }) {
  const label = kind === 'tournament' ? 'Tournaments' : 'Scrims';
  const [q, setQ] = useState(''); const [dq, setDq] = useState('');
  const [status, setStatus] = useState(''); const [mode, setMode] = useState('');
  const [items, setItems] = useState<EventItem[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true); const [more, setMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { const t = setTimeout(() => setDq(q.trim().toLowerCase()), 350); return () => clearTimeout(t); }, [q]);

  async function load(after: string | null) {
    const p = new URLSearchParams({ kind });
    if (status) p.set('status', status); if (mode) p.set('mode', mode); if (dq) p.set('q', dq); if (after) p.set('cursor', after);
    const r = await api<{ items: EventItem[]; nextCursor: string | null }>(`/tournaments?${p}`, { auth: false });
    return r;
  }
  useEffect(() => {
    let alive = true; setLoading(true); setError(null);
    load(null).then((r) => { if (alive) { setItems(r.items); setCursor(r.nextCursor); } })
      .catch((e: Error) => alive && setError(e.message)).finally(() => alive && setLoading(false));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, status, mode, dq]);

  async function loadMore() {
    setMore(true);
    try { const r = await load(cursor); setItems((s) => [...s, ...r.items]); setCursor(r.nextCursor); }
    catch (e) { setError((e as Error).message); } finally { setMore(false); }
  }

  const selectCls = 'h-11 rounded-ctl border border-border bg-surface px-3 text-sm';
  return (
    <div>
      <PageHeader title={label} description={kind === 'tournament' ? 'Browse, search and register for custom tournaments.' : 'Practice lobbies: upcoming, ongoing and completed.'} />
      <div className="mb-5 flex flex-col gap-3 sm:flex-row">
        <label className="relative flex-1">
          <span className="sr-only">Search {label.toLowerCase()}</span>
          <Search className="pointer-events-none absolute left-3 top-3 h-5 w-5 text-muted" aria-hidden />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${label.toLowerCase()} by name`}
            className="h-11 w-full rounded-ctl border border-border bg-surface pl-10 pr-3 text-sm placeholder:text-muted" />
        </label>
        <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)} className={selectCls}>
          {STATUSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <select aria-label="Game mode" value={mode} onChange={(e) => setMode(e.target.value)} className={selectCls}>
          {MODES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </div>
      {loading ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"><CardSkeleton /><CardSkeleton /><CardSkeleton /></div>
        : error ? <ErrorState body={error} onRetry={() => setStatus((s) => s)} />
        : items.length === 0 ? <EmptyState icon={kind === 'tournament' ? Trophy : Swords} title={`No ${label.toLowerCase()} found`} body={dq || status || mode ? 'Try clearing the search or filters.' : 'Once an admin creates one, it will be listed here.'} />
        : (<>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{items.map((e) => <EventCard key={e.id} e={e} />)}</div>
            {cursor && <div className="mt-6 text-center"><Button variant="secondary" loading={more} onClick={() => void loadMore()}>Load more</Button></div>}
          </>)}
    </div>
  );
}
