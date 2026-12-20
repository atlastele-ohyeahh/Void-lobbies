import { Router } from 'express';
import { z } from 'zod';
import { FieldValue } from 'firebase-admin/firestore';
import { adminAuth, db } from '../../lib/firebaseAdmin.js';
import { requireAuth } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { authLimiter } from '../../middleware/rateLimit.js';
import { conflict, notFound } from '../../lib/errors.js';

export const authRouter = Router();

const bootstrapSchema = z.object({
  displayName: z.string().trim().min(2).max(24),
  ffUid: z.string().trim().regex(/^\d{6,14}$/, 'Free Fire UID must be 6 to 14 digits'),
});

/**
 * Called once after Firebase signup. Creates the profile, locks the Free Fire UID to this account,
 * and sets role=player. Role is never taken from the request. Safe to call again (idempotent).
 */
authRouter.post('/bootstrap', authLimiter, requireAuth, validateBody(bootstrapSchema), async (req, res, next) => {
  try {
    const { uid, email } = req.user!;
    const { displayName, ffUid } = req.body as z.infer<typeof bootstrapSchema>;
    const userRef = db.collection('users').doc(uid);

    await db.runTransaction(async (tx) => {
      const existing = await tx.get(userRef);
      if (existing.exists) return; // already bootstrapped

      const lockRef = db.collection('uidLocks').doc(ffUid);
      const lock = await tx.get(lockRef);
      if (lock.exists && lock.data()?.userId !== uid) {
        throw conflict('That Free Fire UID is already linked to another account');
      }
      const now = FieldValue.serverTimestamp();
      tx.set(lockRef, { userId: uid });
      tx.set(userRef, {
        displayName, displayNameLower: displayName.toLowerCase(), email: email ?? null, ffUid,
        photoURL: null, role: 'player', teamId: null, themePref: 'system', banned: false,
        stats: { matches: 0, kills: 0, points: 0, wins: 0, mvps: 0, placementSum: 0 },
        createdAt: now, updatedAt: now,
      });
      tx.set(userRef.collection('public').doc('profile'), {
        displayName, photoURL: null, ffUid, createdAt: now,
        stats: { matches: 0, kills: 0, points: 0, wins: 0, mvps: 0, placementSum: 0 },
      });
    });

    const record = await adminAuth.getUser(uid);
    if (!record.customClaims?.role) await adminAuth.setCustomUserClaims(uid, { role: 'player' }); // never overwrite admin
    await adminAuth.updateUser(uid, { displayName });
    res.status(201).json({ ok: true });
  } catch (e) { next(e); }
});

authRouter.get('/me', requireAuth, async (req, res, next) => {
  try {
    const snap = await db.collection('users').doc(req.user!.uid).get();
    if (!snap.exists) throw notFound('Profile not set up yet');
    const d = snap.data()!;
    res.json({
      uid: req.user!.uid, role: req.user!.role,
      displayName: d.displayName, ffUid: d.ffUid, photoURL: d.photoURL ?? null,
      teamId: d.teamId ?? null, themePref: d.themePref ?? 'system', stats: d.stats,
    });
  } catch (e) { next(e); }
});
