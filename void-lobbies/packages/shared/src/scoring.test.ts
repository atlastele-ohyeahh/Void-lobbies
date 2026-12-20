import { describe, expect, it } from 'vitest';
import { DEFAULT_SCORING, calculateScore, rankRows } from './scoring';
import { monthKey, weekKey } from './periods';

describe('calculateScore', () => {
  it('adds kill, placement and booyah points', () => {
    const cfg = { ...DEFAULT_SCORING, booyahBonus: 5 };
    expect(calculateScore({ placement: 1, kills: 7 }, cfg)).toEqual({
      killPoints: 7, placementPoints: 12, bonusPoints: 5, totalPoints: 24,
    });
  });
  it('scores 0 placement points outside the table', () => {
    expect(calculateScore({ placement: 20, kills: 2 }, DEFAULT_SCORING).totalPoints).toBe(2);
  });
  it('rejects invalid input', () => {
    expect(() => calculateScore({ placement: 0, kills: 1 }, DEFAULT_SCORING)).toThrow();
    expect(() => calculateScore({ placement: 1, kills: -1 }, DEFAULT_SCORING)).toThrow();
  });
});

describe('rankRows', () => {
  it('breaks ties by wins then kills', () => {
    const base = { avgPlacement: 5 };
    const rows = [
      { id: 'a', totalPoints: 50, wins: 1, kills: 20, ...base },
      { id: 'b', totalPoints: 50, wins: 2, kills: 10, ...base },
      { id: 'c', totalPoints: 60, wins: 0, kills: 5, ...base },
    ];
    expect(rankRows(rows, DEFAULT_SCORING.tieBreakers).map((r) => r.id)).toEqual(['c', 'b', 'a']);
  });
});

describe('period keys (Asia/Kolkata)', () => {
  it('uses Monday-start ISO weeks', () => {
    expect(weekKey(new Date('2026-12-20T10:00:00+05:30'))).toBe('W2026-51'); // Sunday
    expect(weekKey(new Date('2026-12-21T00:30:00+05:30'))).toBe('W2026-52'); // Monday
  });
  it('rolls month on local midnight', () => {
    expect(monthKey(new Date('2026-12-31T23:30:00+05:30'))).toBe('M2026-12');
    expect(monthKey(new Date('2026-12-31T19:00:00Z'))).toBe('M2027-01'); // 00:30 IST Jan 1
  });
});

import { computeResults, contributionOf, diffStat, addStat, ZERO_STAT } from './results';
describe('computeResults', () => {
  const regs = new Map([
    ['r1', { registrationId: 'r1', teamId: 't1', teamName: 'Alpha', players: [{ uid: 'a', name: 'A' }, { uid: 'b', name: 'B' }] }],
    ['r2', { registrationId: 'r2', teamId: 't2', teamName: 'Beta', players: [{ uid: 'c', name: 'C' }] }],
  ]);
  const inputs = [
    { registrationId: 'r2', placement: 2, players: [{ uid: 'c', kills: 5 }] },
    { registrationId: 'r1', placement: 1, players: [{ uid: 'a', kills: 5 }, { uid: 'b', kills: 1 }] },
  ];
  it('derives team kills, points and MVP (tie goes to better placement)', () => {
    const r = computeResults(inputs, regs, DEFAULT_SCORING);
    expect(r.entries[0]).toMatchObject({ teamName: 'Alpha', teamKills: 6, totalPoints: 18 });
    expect(r.entries[0]!.players.find((p) => p.uid === 'a')!.points).toBe(5 + 12);
    expect(r.mvp?.uid).toBe('a');
  });
  it('rejects duplicate placements, unknown players and bad kills', () => {
    expect(() => computeResults([{ ...inputs[1]!, placement: 2 }, inputs[0]!], regs, DEFAULT_SCORING)).toThrow();
    expect(() => computeResults([{ registrationId: 'r1', placement: 1, players: [{ uid: 'zzz', kills: 1 }] }], regs, DEFAULT_SCORING)).toThrow();
    expect(() => computeResults([{ registrationId: 'r1', placement: 1, players: [{ uid: 'a', kills: -1 }] }], regs, DEFAULT_SCORING)).toThrow();
  });
  it('a correction applies only the difference (no double counting)', () => {
    const p = { weekly: 'W1', monthly: 'M1', overall: 'ALL' };
    const v1 = contributionOf(computeResults(inputs, regs, DEFAULT_SCORING).entries[0]!, p);
    const corrected = inputs.map((i) => i.registrationId === 'r1' ? { ...i, players: [{ uid: 'a', kills: 7 }, { uid: 'b', kills: 1 }] } : i);
    const v2 = contributionOf(computeResults(corrected, regs, DEFAULT_SCORING).entries[0]!, p);
    let row = addStat(ZERO_STAT, v1.team);            // first publish
    row = addStat(row, diffStat(v2.team, v1.team));    // correction
    expect(row).toEqual(v2.team);                      // equals a fresh publish of the corrected result
    expect(row.matches).toBe(1);
  });
});
