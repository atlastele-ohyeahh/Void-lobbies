import { useEffect, useState } from 'react';
import { BarChart3 } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { CardSkeleton } from '@/components/ui/Skeleton';
import { EmptyState, ErrorState } from '@/components/ui/States';
import { RankTable, type RankRow } from '@/components/ui/RankTable';
import { useAuth } from '@/app/AuthProvider';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';

function Segmented<T extends string>({ value, onChange, options, label }: {
  value: T; onChange: (v: T) => void; options: { id: T; label: string }[]; label: string;
}) {
  return (
    <div role="tablist" aria-label={label} className="inline-flex rounded-ctl border border-border bg-surface p-1">
      {options.map((o) => (
        <button key={o.id} role="tab" aria-selected={value === o.id} onClick={() => onChange(o.id)}
          className={cn('rounded-[6px] px-4 py-2 text-sm font-medium transition-colors', value === o.id ? 'bg-accent text-accent-fg' : 'text-muted hover:text-fg')}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

type Period = 'weekly' | 'monthly' | 'overall';
export default function Rankings() {
  const { profile } = useAuth();
  const [period, setPeriod] = useState<Period>('weekly');
  const [scope, setScope] = useState<'player' | 'team'>('player');
  const [ago, setAgo] = useState(0);
  const [rows, setRows] = useState<RankRow[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true); const [more, setMore] = useState(false);
  const [error, setError] = useState<string | null>(null); const [tick, setTick] = useState(0);

  const url = (after: string | null, offset: number) => {
    const p = new URLSearchParams({ period, scope, ago: String(period === 'overall' ? 0 : ago), offset: String(offset) });
    if (after) p.set('cursor', after);
    return `/leaderboards?${p}`;
  };
  useEffect(() => {
    let alive = true; setLoading(true); setError(null);
    api<{ items: RankRow[]; nextCursor: string | null }>(url(null, 0), { auth: false })
      .then((r) => { if (alive) { setRows(r.items); setCursor(r.nextCursor); } })
      .catch((e: Error) => alive && setError(e.message)).finally(() => alive && setLoading(false));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [period, scope, ago, tick]);

  async function loadMore() {
    setMore(true);
    try { const r = await api<{ items: RankRow[]; nextCursor: string | null }>(url(cursor, rows.length), { auth: false }); setRows((s) => [...s, ...r.items]); setCursor(r.nextCursor); }
    catch (e) { setError((e as Error).message); } finally { setMore(false); }
  }
  const agoLabel = (n: number) => (period === 'weekly' ? (n === 0 ? 'This week' : n === 1 ? 'Last week' : `${n} weeks ago`) : n === 0 ? 'This month' : n === 1 ? 'Last month' : `${n} months ago`);

  return (
    <div>
      <PageHeader title="Rankings" description="Built only from official, published results. Ranked by points, then wins, then kills, then average placement." />
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Segmented label="Period" value={period} onChange={(p) => { setPeriod(p); setAgo(0); }}
          options={[{ id: 'weekly', label: 'Weekly' }, { id: 'monthly', label: 'Monthly' }, { id: 'overall', label: 'Overall' }]} />
        <Segmented label="Scope" value={scope} onChange={setScope} options={[{ id: 'player', label: 'Players' }, { id: 'team', label: 'Teams' }]} />
        {period !== 'overall' && (
          <select aria-label="Which period" value={ago} onChange={(e) => setAgo(Number(e.target.value))} className="h-10 rounded-ctl border border-border bg-surface px-3 text-sm">
            {[0, 1, 2, 3].map((n) => <option key={n} value={n}>{agoLabel(n)}</option>)}
          </select>)}
      </div>
      {loading ? <CardSkeleton />
        : error ? <ErrorState body={error} onRetry={() => setTick((t) => t + 1)} />
        : rows.length === 0 ? <EmptyState icon={BarChart3} title="No rankings yet" body="Rankings fill in once official results are published for this period." />
        : (<>
            <RankTable rows={rows} showMvps={scope === 'player'} highlightId={scope === 'player' ? profile?.uid : profile?.teamId} />
            {cursor && <div className="mt-5 text-center"><Button variant="secondary" loading={more} onClick={() => void loadMore()}>Load more</Button></div>}
          </>)}
    </div>
  );
}
