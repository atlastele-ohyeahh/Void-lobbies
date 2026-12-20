import { cn } from '@/lib/cn';

export interface RankRow { rank: number; id: string; name: string; points: number; kills: number; matches: number; wins: number; mvps?: number; avgPlacement: number }

/** Scrolls sideways inside its own container on narrow screens; the rank and name columns stay readable. */
export function RankTable({ rows, highlightId, showMvps = false }: { rows: RankRow[]; highlightId?: string | null; showMvps?: boolean }) {
  return (
    <div className="overflow-x-auto rounded-card border border-border bg-surface">
      <table className="w-full min-w-[32rem] text-sm">
        <thead><tr className="text-left text-muted">
          <th className="px-3 py-2.5 font-medium">#</th><th className="py-2.5 font-medium">Name</th>
          <th className="px-3 py-2.5 text-right font-medium">Points</th><th className="px-3 py-2.5 text-right font-medium">Kills</th>
          <th className="px-3 py-2.5 text-right font-medium">Matches</th><th className="px-3 py-2.5 text-right font-medium">Wins</th>
          {showMvps && <th className="px-3 py-2.5 text-right font-medium">MVP</th>}
          <th className="px-3 py-2.5 text-right font-medium">Avg place</th>
        </tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.id} className={cn('border-t border-border', r.id === highlightId && 'bg-accent/10')}>
            <td className="px-3 py-2.5 tabular-nums text-muted">{r.rank}</td>
            <td className="py-2.5 font-medium">{r.name}{r.id === highlightId && <span className="ml-2 text-xs text-accent">you</span>}</td>
            <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{r.points}</td>
            <td className="px-3 py-2.5 text-right tabular-nums">{r.kills}</td>
            <td className="px-3 py-2.5 text-right tabular-nums">{r.matches}</td>
            <td className="px-3 py-2.5 text-right tabular-nums">{r.wins}</td>
            {showMvps && <td className="px-3 py-2.5 text-right tabular-nums">{r.mvps ?? 0}</td>}
            <td className="px-3 py-2.5 text-right tabular-nums">{r.avgPlacement ? r.avgPlacement.toFixed(1) : '–'}</td>
          </tr>))}</tbody>
      </table>
    </div>
  );
}
