import { Router } from 'express';
import { db } from '../../lib/firebaseAdmin.js';
import { serialize } from '../../lib/serialize.js';

export const announcementsRouter = Router();
announcementsRouter.get('/', async (req, res, next) => {
  try {
    const limit = Math.min(Number(req.query.limit) || 20, 50);
    const snap = await db.collection('announcements').where('status', '==', 'published').orderBy('publishedAt', 'desc').limit(limit).get();
    res.setHeader('Cache-Control', 'public, max-age=30');
    res.json(serialize(snap.docs.map((d) => ({ id: d.id, title: d.data().title, body: d.data().body, type: d.data().type, tournamentId: d.data().tournamentId ?? null, publishedAt: d.data().publishedAt }))));
  } catch (e) { next(e); }
});
