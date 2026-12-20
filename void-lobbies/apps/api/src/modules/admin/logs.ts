import { Router } from 'express';
import { db } from '../../lib/firebaseAdmin.js';
import { serialize } from '../../lib/serialize.js';

export const adminLogsRouter = Router();
adminLogsRouter.get('/', async (req, res, next) => {
  try {
    let q = db.collection('adminLogs').orderBy('at', 'desc');
    const cursor = Number(req.query.cursor);
    if (cursor) q = q.startAfter(new Date(cursor));
    const snap = await q.limit(51).get();
    const docs = snap.docs.slice(0, 50);
    const last = docs[docs.length - 1];
    res.json({
      items: docs.map((d) => serialize({ id: d.id, ...d.data() })),
      nextCursor: snap.docs.length > 50 && last ? String(last.data().at.toMillis()) : null,
    });
  } catch (e) { next(e); }
});
