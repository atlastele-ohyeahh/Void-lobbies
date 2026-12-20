import { Router } from 'express';
import { FieldValue } from 'firebase-admin/firestore';
import { z } from 'zod';
import { certificateIssueSchema } from '@void/shared';
import { db } from '../../lib/firebaseAdmin.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { audit } from '../../lib/audit.js';
import { notifyUsers } from '../../lib/notify.js';
import { conflict, notFound } from '../../lib/errors.js';
import { serialize } from '../../lib/serialize.js';

export const certificatesRouter = Router();
export const adminCertificatesRouter = Router();
certificatesRouter.use(requireAuth);
adminCertificatesRouter.use(requireAuth, requireRole('admin', 'superadmin'));

certificatesRouter.get('/mine', async (req, res, next) => {
  try {
    const snap = await db.collection('certificates').where('uid', '==', req.user!.uid).orderBy('issuedAt', 'desc').limit(50).get();
    res.json(serialize(snap.docs.map((d) => ({ id: d.id, ...d.data() }))));
  } catch (e) { next(e); }
});
/** Only the owner (or an admin) can open a certificate. The web page renders it for printing or saving as PDF. */
certificatesRouter.get('/:id', async (req, res, next) => {
  try {
    const snap = await db.doc(`certificates/${String(req.params.id)}`).get();
    const admin = req.user!.role !== 'player';
    if (!snap.exists || (snap.data()!.uid !== req.user!.uid && !admin)) throw notFound('Certificate not found');
    res.json(serialize({ id: snap.id, ...snap.data() }));
  } catch (e) { next(e); }
});

adminCertificatesRouter.get('/', async (req, res, next) => {
  try {
    const tid = String(req.query.tournamentId ?? '');
    const snap = await (tid ? db.collection('certificates').where('tournamentId', '==', tid) : db.collection('certificates')).limit(200).get();
    res.json(serialize(snap.docs.map((d) => ({ id: d.id, ...d.data() }))));
  } catch (e) { next(e); }
});
adminCertificatesRouter.post('/', validateBody(certificateIssueSchema), async (req, res, next) => {
  try {
    const b = req.body as z.infer<typeof certificateIssueSchema>;
    const [t, u] = await Promise.all([db.doc(`tournaments/${b.tournamentId}`).get(), db.doc(`users/${b.uid}/public/profile`).get()]);
    if (!t.exists || !u.exists) throw notFound('Event or player not found');
    if (t.data()!.status !== 'completed') throw conflict('Certificates can be issued after the event is completed');
    const id = `${b.tournamentId}_${b.uid}_${b.kind}`; // deterministic: issuing twice cannot create duplicates
    const ref = db.doc(`certificates/${id}`);
    if ((await ref.get()).exists) throw conflict('That certificate was already issued');
    await ref.set({ tournamentId: b.tournamentId, tournamentName: t.data()!.name, uid: b.uid, playerName: u.data()!.displayName, kind: b.kind, issuedBy: req.user!.uid, issuedAt: FieldValue.serverTimestamp() });
    await audit(req.user!, 'certificate.issued', { type: 'certificate', id }, `${b.kind} certificate for ${u.data()!.displayName}`);
    await notifyUsers([b.uid], { type: 'certificate', title: 'You received a certificate', body: t.data()!.name, link: `/certificates/${id}` });
    res.status(201).json({ id });
  } catch (e) { next(e); }
});
