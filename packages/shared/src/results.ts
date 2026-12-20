import { calculateScore, type ScoringConfig } from './scoring';

export interface RegInfo {
  registrationId: string; teamId: string | null; teamName: string; players: { uid: string; name: string }[];
}
export interface ResultEntryInput {
  registrationId: string; placement: number; players: { uid: string; kills: number }[];
}
export interface ComputedPlayer { uid: string; name: string; kills: number; points: number; isMvp: boolean }
export interface ComputedEntry {
  registrationId: string; teamId: string | null; teamName: string; placement: number; teamKills: number;
  killPoints: number; placementPoints: number; bonusPoints: number; totalPoints: number; players: ComputedPlayer[];
}
export interface MvpInfo { uid: string; name: string; kills: number; teamName: string }

const MAX_KILLS = 60;

/**
 * Pure and deterministic. The server is the only place that stores the output.
 * Team kills are DERIVED from player kills, never accepted from the client.
 * Player points = own kills x kill points + the team's placement and bonus points.
 * MVP = most kills in the match; ties go to the better placement, then to the lower uid. No kills, no MVP.
 */
export function computeResults(
  inputs: ResultEntryInput[], regs: Map<string, RegInfo>, config: ScoringConfig,
): { entries: ComputedEntry[]; mvp: MvpInfo | null } {
  if (inputs.length === 0) throw new RangeError('Add at least one team or player');
  const seenReg = new Set<string>(), seenPlace = new Set<number>();
  const entries: ComputedEntry[] = inputs.map((inp) => {
    const reg = regs.get(inp.registrationId);
    if (!reg) throw new RangeError('A result refers to a registration that is not approved for this event');
    if (seenReg.has(inp.registrationId)) throw new RangeError(`${reg.teamName} appears twice`);
    seenReg.add(inp.registrationId);
    if (!Number.isInteger(inp.placement) || inp.placement < 1) throw new RangeError(`${reg.teamName}: placement must be a whole number from 1`);
    if (seenPlace.has(inp.placement)) throw new RangeError(`Placement ${inp.placement} is used twice`);
    seenPlace.add(inp.placement);

    const killsByUid = new Map<string, number>();
    for (const p of inp.players) {
      if (!reg.players.some((x) => x.uid === p.uid)) throw new RangeError(`${reg.teamName}: unknown player`);
      if (killsByUid.has(p.uid)) throw new RangeError(`${reg.teamName}: a player is listed twice`);
      if (!Number.isInteger(p.kills) || p.kills < 0 || p.kills > MAX_KILLS) throw new RangeError(`${reg.teamName}: kills must be 0 to ${MAX_KILLS}`);
      killsByUid.set(p.uid, p.kills);
    }
    const teamKills = [...killsByUid.values()].reduce((a, b) => a + b, 0);
    const score = calculateScore({ placement: inp.placement, kills: teamKills }, config);
    const shared = score.placementPoints + score.bonusPoints;
    return {
      registrationId: reg.registrationId, teamId: reg.teamId, teamName: reg.teamName, placement: inp.placement, teamKills, ...score,
      players: reg.players.map((pl) => {
        const kills = killsByUid.get(pl.uid) ?? 0;
        return { uid: pl.uid, name: pl.name, kills, points: kills * config.killPoints + shared, isMvp: false };
      }),
    };
  }).sort((a, b) => a.placement - b.placement);

  let best: { p: ComputedPlayer; e: ComputedEntry } | null = null;
  for (const e of entries) for (const p of e.players) {
    if (p.kills === 0) continue;
    if (!best || p.kills > best.p.kills || (p.kills === best.p.kills && (e.placement < best.e.placement || (e.placement === best.e.placement && p.uid < best.p.uid)))) best = { p, e };
  }
  if (best) best.p.isMvp = true;
  return { entries, mvp: best ? { uid: best.p.uid, name: best.p.name, kills: best.p.kills, teamName: best.e.teamName } : null };
}

// ---------- aggregation helpers (used when publishing or correcting) ----------
export interface Stat { matches: number; points: number; kills: number; wins: number; mvps: number; placementSum: number }
export const ZERO_STAT: Stat = { matches: 0, points: 0, kills: 0, wins: 0, mvps: 0, placementSum: 0 };

/** What one published entry contributed. Stored on the entry so a correction applies only the difference. */
export interface Contribution {
  registrationId: string; teamId: string | null; teamName: string; placement: number;
  team: Stat; players: { uid: string; name: string; stat: Stat }[];
  periods: { weekly: string; monthly: string; overall: string };
}

export function contributionOf(e: ComputedEntry, periods: Contribution['periods']): Contribution {
  const win = e.placement === 1 ? 1 : 0;
  return {
    registrationId: e.registrationId, teamId: e.teamId, teamName: e.teamName, placement: e.placement, periods,
    team: { matches: 1, points: e.totalPoints, kills: e.teamKills, wins: win, mvps: e.players.some((p) => p.isMvp) ? 1 : 0, placementSum: e.placement },
    players: e.players.map((p) => ({ uid: p.uid, name: p.name, stat: { matches: 1, points: p.points, kills: p.kills, wins: win, mvps: p.isMvp ? 1 : 0, placementSum: e.placement } })),
  };
}

export const diffStat = (next: Stat | null, prev: Stat | null): Stat => {
  const n = next ?? ZERO_STAT, p = prev ?? ZERO_STAT;
  return { matches: n.matches - p.matches, points: n.points - p.points, kills: n.kills - p.kills, wins: n.wins - p.wins, mvps: n.mvps - p.mvps, placementSum: n.placementSum - p.placementSum };
};
export const addStat = (row: Stat, d: Stat): Stat => ({
  matches: row.matches + d.matches, points: row.points + d.points, kills: row.kills + d.kills,
  wins: row.wins + d.wins, mvps: row.mvps + d.mvps, placementSum: row.placementSum + d.placementSum,
});
export const isZeroStat = (s: Stat) => Object.values(s).every((v) => v === 0);
export const avgPlacement = (s: Stat) => (s.matches > 0 ? Math.round((s.placementSum / s.matches) * 100) / 100 : 0);
export const sameContribution = (a: Contribution | null, b: Contribution | null) => JSON.stringify(a) === JSON.stringify(b);
