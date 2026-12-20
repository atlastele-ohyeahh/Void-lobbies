import { Router } from 'express';
import { z } from 'zod';
import { periodKeysFor, rankRows, scoringConfigSchema, DEFAULT_SCORING } from '@void/shared';
import { db } from '../../lib/firebaseAdmin.js';
import { badRequest, notFound } from '../../lib/errors.js';
import { env } from '../../config/env.js';

export const leaderboardsRouter = Router();
export const standingsRouter = Router({ mergeParams: true });

const q = z.object({
  period: z.enum(['weekly', 'monthly', 'overall']),
  scope: z.enum(['player', 'team']),
  ago: z.coerce.number().int().min(0).max(11).default(0),
  limit: z.coerce.number().int().min(1).max(50).default(50),
  cursor: z.string().optional(),
  offset: z.coerce.number().int().min(0).max(5000).default(0),
});

/** The key of the week or month `ago` periods before now, using the shared timezone and week rules. */
function keyFor(period: 'weekly' | 'monthly' | 'overall', ago: number) {
  if (period === 'overall') return 'ALL';
  const d = new Date();
  if (period === 'weekly') d.setUTCDate(d.getUTCDate() - 7 * ago); else d.setUTCMonth(d.getUTCMonth() - ago, 15);
  return periodKeysFor(d, env.TIMEZONE)[period];
}

const toRow = (rank: number, id: string, d: FirebaseFirestore.DocumentData) => ({
  rank, id, name: d.name, points: d.points, kills: d.kills, matches: d.matches, wins: d.wins, mvps: d.mvps ?? 0, avgPlacement: d.avgPlacement,
});

/**
 * Ranked by points, then wins, then kills, then average placement (lower is better): the same order everywhere.
 * Rows come from precomputed documents that are updated only when results are published or corrected.
 */
leaderboardsRouter.get('/', async (req, res, next) => {
  try {
    const p = q.safeParse(req.query);
    if (!p.success) throw badRequest('Invalid leaderboard request');
    const { period, scope, ago, limit, cursor, offset } = p.data;
    const key = keyFor(period, ago);
    let query = db.collection(`leaderboards/${key}_${scope}/entries`).orderBy('points', 'desc').orderBy('wins', 'desc').orderBy('kills', 'desc').orderBy('avgPlacement', 'asc');
    if (cursor) {
      try { query = query.startAfter(...(JSON.parse(Buffer.from(cursor, 'base64url').toString()) as unknown[])); } catch { throw badRequest('Invalid cursor'); }
    }
    const snap = await query.limit(limit + 1).get();
    const docs = snap.docs.slice(0, limit);
    const last = docs[docs.length - 1];
    const nextCursor = snap.docs.length > limit && last
      ? Buffer.from(JSON.stringify([last.data().points, last.data().wins, last.data().kills, last.data().avgPlacement])).toString('base64url') : null;
    res.setHeader('Cache-Control', 'public, max-age=30');
    res.json({ key, items: docs.map((d, i) => toRow(offset + i + 1, d.id, d.data())), nextCursor });
  } catch (e) { next(e); }
});

const sq = z.object({ view: z.enum(['overall', 'match', 'map']).default('overall'), matchId: z.string().optional(), map: z.string().optional() });

interface Agg { id: string; name: string; totalPoints: number; kills: number; matches: number; wins: number; placementSum: number }

/** Event standings: overall, one match, or one map. Only published results are ever used. */
standingsRouter.get('/', async (req, res, next) => {
  try {
    const id = String((req.params as Record<string, string>).id);
    const p = sq.safeParse(req.query);
    if (!p.success) throw badRequest('Invalid standings request');
    const { view, matchId, map } = p.data;
    const t = await db.doc(`tournaments/${id}`).get();
    if (!t.exists || ['draft', 'archived'].includes(t.data()!.status)) throw notFound('Event not found');
    const cfg = scoringConfigSchema.safeParse(t.data()!.scoring);
    const tie = (cfg.success ? cfg.data : DEFAULT_SCORING).tieBreakers;

    let aggs: Agg[] = [];
    if (view === 'overall') {
      const snap = await db.collection(`standings/${id}/entries`).get();
      aggs = snap.docs.map((d) => ({ id: d.id, name: d.data().name, totalPoints: d.data().points, kills: d.data().kills, matches: d.data().matches, wins: d.data().wins, placementSum: d.data().placementSum }));
    } else {
      let matchIds: string[] = [];
      if (view === 'match') {
        if (!matchId) throw badRequest('matchId is required');
        const m = await db.doc(`matches/${matchId}`).get();
        if (!m.exists || m.data()!.tournamentId !== id || m.data()!.resultsStatus !== 'published') throw notFound('Results are not published for that match');
        matchIds = [matchId];
      } else {
        if (!map) throw badRequest('map is required');
        const ms = await db.collection('matches').where('tournamentId', '==', id).where('map', '==', map).where('resultsStatus', '==', 'published').get();
        matchIds = ms.docs.map((d) => d.id);
      }
      const all = await Promise.all(matchIds.map((m) => db.collection(`matchResults/${m}/entries`).get()));
      const by = new Map<string, Agg>();
      all.forEach((s) => s.docs.forEach((d) => {
        const e = d.data(); if (e.removed) return;
        const a = by.get(d.id) ?? { id: d.id, name: e.teamName, totalPoints: 0, kills: 0, matches: 0, wins: 0, placementSum: 0 };
        a.totalPoints += e.totalPoints; a.kills += e.teamKills; a.matches += 1; a.wins += e.placement === 1 ? 1 : 0; a.placementSum += e.placement;
        by.set(d.id, a);
      }));
      aggs = [...by.values()];
    }
    const ranked = rankRows(aggs.map((a) => ({ ...a, avgPlacement: a.matches ? a.placementSum / a.matches : 0 })), tie);
    res.setHeader('Cache-Control', 'public, max-age=30');
    res.json({ maps: t.data()!.maps, rows: ranked.map((r, i) => ({ rank: i + 1, id: r.id, name: r.name, points: r.totalPoints, kills: r.kills, matches: r.matches, wins: r.wins, avgPlacement: Math.round(r.avgPlacement * 100) / 100 })) });
  } catch (e) { next(e); }
});
