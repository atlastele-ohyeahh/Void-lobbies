import { z } from 'zod';

export const scoringConfigSchema = z.object({
  killPoints: z.number().min(0).max(100),
  /** placement (1-based) -> points. Missing placements score 0. */
  placementPoints: z.record(z.string().regex(/^\d+$/), z.number().min(0).max(1000)),
  booyahBonus: z.number().min(0).max(1000).default(0),
  bonuses: z
    .array(z.object({ key: z.string().min(1), label: z.string().min(1), points: z.number() }))
    .max(10)
    .default([]),
  tieBreakers: z
    .array(z.enum(['totalPoints', 'wins', 'kills', 'avgPlacement']))
    .default(['totalPoints', 'wins', 'kills', 'avgPlacement']),
});
export type ScoringConfig = z.infer<typeof scoringConfigSchema>;

export interface ScoreInput {
  placement: number; // 1-based
  kills: number; // team kills
  bonusKeys?: string[]; // keys of extra bonuses awarded by the admin
}

export interface ScoreBreakdown {
  killPoints: number;
  placementPoints: number;
  bonusPoints: number;
  totalPoints: number;
}

/** Free Fire style default: 1st=12, 2nd=9, 3rd=8 ... 12th=1, 1 point per kill. */
export const DEFAULT_SCORING: ScoringConfig = {
  killPoints: 1,
  placementPoints: { '1': 12, '2': 9, '3': 8, '4': 7, '5': 6, '6': 5, '7': 4, '8': 3, '9': 2, '10': 1, '11': 1, '12': 1 },
  booyahBonus: 0,
  bonuses: [],
  tieBreakers: ['totalPoints', 'wins', 'kills', 'avgPlacement'],
};

/**
 * Pure scoring function. The server is the only place that persists its output;
 * the admin UI may call it for live preview only.
 */
export function calculateScore(input: ScoreInput, config: ScoringConfig): ScoreBreakdown {
  if (!Number.isInteger(input.placement) || input.placement < 1) {
    throw new RangeError('placement must be a positive integer');
  }
  if (!Number.isInteger(input.kills) || input.kills < 0) {
    throw new RangeError('kills must be a non-negative integer');
  }
  const killPoints = input.kills * config.killPoints;
  const placementPoints = config.placementPoints[String(input.placement)] ?? 0;
  const booyah = input.placement === 1 ? config.booyahBonus : 0;
  const extra = (input.bonusKeys ?? []).reduce((sum, key) => {
    const b = config.bonuses.find((x) => x.key === key);
    return sum + (b?.points ?? 0);
  }, 0);
  const bonusPoints = booyah + extra;
  return { killPoints, placementPoints, bonusPoints, totalPoints: killPoints + placementPoints + bonusPoints };
}

export interface RankRow {
  id: string;
  totalPoints: number;
  wins: number;
  kills: number;
  avgPlacement: number;
}

/** Deterministic ranking using the configured tie-break order. */
export function rankRows<T extends RankRow>(rows: T[], tieBreakers: ScoringConfig['tieBreakers']): T[] {
  const cmp = (a: T, b: T): number => {
    for (const rule of tieBreakers) {
      let d = 0;
      if (rule === 'totalPoints') d = b.totalPoints - a.totalPoints;
      if (rule === 'wins') d = b.wins - a.wins;
      if (rule === 'kills') d = b.kills - a.kills;
      if (rule === 'avgPlacement') d = a.avgPlacement - b.avgPlacement;
      if (d !== 0) return d;
    }
    return a.id.localeCompare(b.id); // stable final fallback
  };
  return [...rows].sort(cmp);
}
