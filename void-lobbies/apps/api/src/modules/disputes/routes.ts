import { Router } from 'express';
import { z } from 'zod';
import { FieldValue } from 'firebase-admin/firestore';
import { disputeCreateSchema, disputeResolveSchema } from '@void/shared';
import { db } from '../../lib/firebaseAdmin.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { audit } from '../../lib/audit.js';
import { notifyUsers } from '../../lib/notify.js';
import { conflict, forbidden, notFound } from '../../lib/errors.js';
import { serialize } from '../../lib/serialize.js';

export const matchDisputesRouter = Router();
export const adminDisputesRouter = Router();

/** A participant of the match's event may dispute its published results. One open dispute per player per match. */
matchDisputesRouter.post('/:id/disputes', requireAuth, validateBody(disputeCreateSchema), async (req, res, next) => {
  try {
    const matchId = String(req.params.id), uid = req.user!.uid;
    const m = await db.doc(`matches/${matchId}`).get();
    if (!m.exists || m.data()!.resultsStatus !== 'published') throw notFound('Results are not published for this match');
    if (!(await db.doc(`tournaments/${m.data()!.tournamentId}/regLocks/${uid}`).get()).exists) throw forbidden('Only participants can dispute results');
    const open = await db.collection('disputes').where('matchId', '==', matchId).where('raisedBy', '==', uid).where('status', 'in', ['open', 'reviewing']).limit(1).get();
    if (!open.empty) throw conflict('You already have an open dispute for this match');
    const ref = await db.collection('disputes').add({
      matchId, matchName: m.data()!.name, tournamentId: m.data()!.tournamentId, raisedBy: uid, raisedByName: req.user!.name ?? 'Player',
      message: (req.body as z.infer<typeof disputeCreateSchema>).message, status: 'open', createdAt: FieldValue.serverTimestamp(),
    });
    res.status(201).json({ id: ref.id });
  } catch (e) { next(e); }
});

adminDisputesRouter.use(requireAuth, requireRole('admin', 'superadmin'));
adminDisputesRouter.get('/', async (req, res, next) => {
  try {
    const status = typeof req.query.status === 'string' ? req.query.status : '';
    let q: FirebaseFirestore.Query = db.collection('disputes');
    if (status) q = q.where('status', '==', status);
    const snap = await q.orderBy('createdAt', 'desc').limit(100).get();
    res.json(serialize(snap.docs.map((d) => ({ id: d.id, ...d.data() }))));
  } catch (e) { next(e); }
});
adminDisputesRouter.post('/:id', validateBody(disputeResolveSchema), async (req, res, next) => {
  try {
    const ref = db.doc(`disputes/${String(req.params.id)}`);
    const snap = await ref.get();
    if (!snap.exists) throw notFound('Dispute not found');
    const b = req.body as z.infer<typeof disputeResolveSchema>;
    await ref.update({ status: b.status, resolution: b.resolution ?? null, resolvedBy: req.user!.uid, resolvedAt: FieldValue.serverTimestamp() });
    await audit(req.user!, `dispute.${b.status}`, { type: 'dispute', id: ref.id }, `Dispute on ${snap.data()!.matchName}: ${b.status}`);
    if (b.status !== 'reviewing') await notifyUsers([snap.data()!.raisedBy], { type: 'dispute', title: `Your dispute was ${b.status}`, body: b.resolution ?? '', link: `/tournaments/${snap.data()!.tournamentId}/results` });
    res.json({ ok: true });
  } catch (e) { next(e); }
});
