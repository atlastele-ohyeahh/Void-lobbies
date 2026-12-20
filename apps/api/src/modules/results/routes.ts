import { Router } from 'express';
import { db } from '../../lib/firebaseAdmin.js';
import { requireAuth } from '../../middleware/auth.js';
import { notFound } from '../../lib/errors.js';
import { serialize } from '../../lib/serialize.js';

export const publicResultsRouter = Router();

/** Published results only. Drafts and unpublished corrections are never returned. */
publicResultsRouter.get('/:id/results', requireAuth, async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const [m, sum] = await Promise.all([db.doc(`matches/${id}`).get(), db.doc(`matchResults/${id}`).get()]);
    if (!m.exists || m.data()!.resultsStatus !== 'published' || sum.data()?.status !== 'published') throw notFound('Results are not published yet');
    const entries = await db.collection(`matchResults/${id}/entries`).orderBy('placement').get();
    res.json(serialize({
      match: { id, name: m.data()!.name, map: m.data()!.map, startsAt: m.data()!.startsAt }, mvp: sum.data()!.mvp ?? null, version: sum.data()!.version ?? 1,
      entries: entries.docs.map((d) => d.data()).filter((e) => !e.removed).map((e) => ({
        registrationId: e.registrationId, teamName: e.teamName, placement: e.placement, teamKills: e.teamKills, killPoints: e.killPoints,
        placementPoints: e.placementPoints, bonusPoints: e.bonusPoints, totalPoints: e.totalPoints,
        players: e.players.map((p: { uid: string; name: string; kills: number; points: number; isMvp: boolean }) => ({ uid: p.uid, name: p.name, kills: p.kills, points: p.points, isMvp: p.isMvp })),
      })),
    }));
  } catch (e) { next(e); }
});
