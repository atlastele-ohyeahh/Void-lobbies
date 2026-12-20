import { Router } from 'express';
import { z } from 'zod';
import { FieldValue } from 'firebase-admin/firestore';
import { adminAuth, db } from '../../lib/firebaseAdmin.js';
import { requireRole } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { audit } from '../../lib/audit.js';
import { badRequest, notFound } from '../../lib/errors.js';

export const adminPeopleRouter = Router();

const prefix = (col: string, field: string, q: string) =>
  db.collection(col).where(field, '>=', q).where(field, '<=', q + '\uf8ff').orderBy(field).limit(25);

adminPeopleRouter.get('/users', async (req, res, next) => {
  try {
    const q = String(req.query.q ?? '').trim().toLowerCase();
    const snap = await (q ? prefix('users', 'displayNameLower', q) : db.collection('users').orderBy('displayNameLower').limit(25)).get();
    res.json(snap.docs.map((d) => { const u = d.data(); return { uid: d.id, displayName: u.displayName, ffUid: u.ffUid, email: u.email, role: u.role ?? 'player', teamId: u.teamId ?? null, banned: !!u.banned }; }));
  } catch (e) { next(e); }
});

const banSchema = z.object({ banned: z.boolean(), reason: z.string().trim().max(200).optional() });
/** Banned players cannot sign in (account disabled), register, or see rooms. Admins cannot be banned and nobody can ban themselves. */
adminPeopleRouter.post('/users/:id/ban', requireRole('admin', 'superadmin'), validateBody(banSchema), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const { banned, reason } = req.body as z.infer<typeof banSchema>;
    if (id === req.user!.uid) throw badRequest('You cannot ban yourself');
    const rec = await adminAuth.getUser(id).catch(() => null);
    if (!rec) throw notFound('User not found');
    if (rec.customClaims?.role === 'admin' || rec.customClaims?.role === 'superadmin') throw badRequest('Remove admin access before banning this account');
    await adminAuth.updateUser(id, { disabled: banned });
    if (banned) await adminAuth.revokeRefreshTokens(id);
    await db.doc(`users/${id}`).set({ banned, banReason: banned ? reason ?? null : null, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    await audit(req.user!, banned ? 'user.banned' : 'user.unbanned', { type: 'user', id }, `${rec.displayName ?? id} ${banned ? 'banned' : 'unbanned'}`, { reason: reason ?? null });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

adminPeopleRouter.get('/teams', async (req, res, next) => {
  try {
    const q = String(req.query.q ?? '').trim().toLowerCase();
    const snap = await (q ? prefix('teams', 'nameLower', q) : db.collection('teams').orderBy('nameLower').limit(25)).get();
    res.json(snap.docs.map((d) => { const t = d.data(); return { id: d.id, name: t.name, memberCount: t.memberCount, captainId: t.captainId, locked: (t.lockedRegistrations ?? 0) > 0 }; }));
  } catch (e) { next(e); }
});
