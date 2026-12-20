import { Router } from 'express';
import { FieldValue } from 'firebase-admin/firestore';
import { db } from '../../lib/firebaseAdmin.js';
import { requireAuth } from '../../middleware/auth.js';
import { serialize } from '../../lib/serialize.js';

export const notificationsRouter = Router();
notificationsRouter.use(requireAuth);

notificationsRouter.get('/', async (req, res, next) => {
  try {
    const col = db.collection(`notifications/${req.user!.uid}/items`);
    const [snap, unread] = await Promise.all([col.orderBy('createdAt', 'desc').limit(30).get(), col.where('readAt', '==', null).count().get()]);
    res.json({ unread: unread.data().count, items: serialize(snap.docs.map((d) => ({ id: d.id, ...d.data() }))) });
  } catch (e) { next(e); }
});
notificationsRouter.post('/read-all', async (req, res, next) => {
  try {
    const snap = await db.collection(`notifications/${req.user!.uid}/items`).where('readAt', '==', null).limit(200).get();
    const b = db.batch(); snap.docs.forEach((d) => b.update(d.ref, { readAt: FieldValue.serverTimestamp() })); await b.commit();
    res.json({ ok: true });
  } catch (e) { next(e); }
});
