import { Router } from 'express';
import { optionalAuth } from '../../middleware/auth.js';
import { db } from '../../lib/firebaseAdmin.js';
import { notFound } from '../../lib/errors.js';
import { publicMatch } from './shared.js';

export const eventMatchesRouter = Router({ mergeParams: true });

const VISIBLE = ['registration_open', 'registration_closed', 'live', 'completed'];

eventMatchesRouter.get('/', optionalAuth, async (req, res, next) => {
  try {
    const id = String((req.params as Record<string, string>).id);
    const t = await db.doc(`tournaments/${id}`).get();
    const isAdmin = req.user?.role === 'admin' || req.user?.role === 'superadmin';
    if (!t.exists || (!isAdmin && !VISIBLE.includes(t.data()!.status))) throw notFound('Event not found');
    const snap = await db.collection('matches').where('tournamentId', '==', id).orderBy('matchNumber').limit(60).get();
    res.json(snap.docs.map((d) => publicMatch(d.id, d.data())));
  } catch (e) { next(e); }
});
