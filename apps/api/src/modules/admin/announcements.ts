import { Router } from 'express';
import { FieldValue } from 'firebase-admin/firestore';
import { announcementInputSchema, type AnnouncementInput } from '@void/shared';
import { db } from '../../lib/firebaseAdmin.js';
import { validateBody } from '../../middleware/validate.js';
import { audit } from '../../lib/audit.js';
import { conflict, notFound } from '../../lib/errors.js';
import { serialize } from '../../lib/serialize.js';

export const adminAnnouncementsRouter = Router();

adminAnnouncementsRouter.get('/', async (_req, res, next) => {
  try {
    const snap = await db.collection('announcements').orderBy('createdAt', 'desc').limit(100).get();
    res.json(serialize(snap.docs.map((d) => ({ id: d.id, ...d.data() }))));
  } catch (e) { next(e); }
});
adminAnnouncementsRouter.post('/', validateBody(announcementInputSchema), async (req, res, next) => {
  try {
    const b = req.body as AnnouncementInput;
    const ref = await db.collection('announcements').add({ ...b, tournamentId: b.tournamentId ?? null, status: 'draft', createdBy: req.user!.uid, createdAt: FieldValue.serverTimestamp() });
    await audit(req.user!, 'announcement.created', { type: 'announcement', id: ref.id }, `Created "${b.title}"`);
    res.status(201).json({ id: ref.id });
  } catch (e) { next(e); }
});
adminAnnouncementsRouter.patch('/:id', validateBody(announcementInputSchema), async (req, res, next) => {
  try {
    const ref = db.doc(`announcements/${String(req.params.id)}`);
    if (!(await ref.get()).exists) throw notFound('Announcement not found');
    const b = req.body as AnnouncementInput;
    await ref.update({ ...b, tournamentId: b.tournamentId ?? null, updatedAt: FieldValue.serverTimestamp() });
    await audit(req.user!, 'announcement.updated', { type: 'announcement', id: ref.id }, `Edited "${b.title}"`);
    res.json({ ok: true });
  } catch (e) { next(e); }
});
for (const [path, to] of [['publish', 'published'], ['archive', 'archived']] as const) {
  adminAnnouncementsRouter.post(`/:id/${path}`, async (req, res, next) => {
    try {
      const ref = db.doc(`announcements/${String(req.params.id)}`);
      const snap = await ref.get();
      if (!snap.exists) throw notFound('Announcement not found');
      if (snap.data()!.status === to) throw conflict(`Already ${to}`);
      await ref.update({ status: to, ...(to === 'published' ? { publishedAt: FieldValue.serverTimestamp() } : {}) });
      await audit(req.user!, `announcement.${to}`, { type: 'announcement', id: ref.id }, `"${snap.data()!.title}" ${to}`);
      res.json({ ok: true });
    } catch (e) { next(e); }
  });
}
