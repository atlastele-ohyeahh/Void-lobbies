import { Router } from 'express';
import { FieldValue } from 'firebase-admin/firestore';
import { db } from '../../lib/firebaseAdmin.js';
import { requireAuth } from '../../middleware/auth.js';
import { roomLimiter } from '../../middleware/rateLimit.js';
import { forbidden, notFound } from '../../lib/errors.js';
import { roomAvailable } from '../matches/shared.js';
import { logger } from '../../lib/logger.js';

export const roomRouter = Router();

/**
 * The only path to room credentials for players. Checks, in order:
 *  1. signed in, not banned
 *  2. holds an APPROVED registration for this match's tournament (via the per-event lock doc, two reads)
 *  3. the match is not finished or cancelled
 *  4. the room has been published (or its scheduled time has passed)
 * Every successful read is logged. Responses are never cached.
 */
roomRouter.get('/:id/room', requireAuth, roomLimiter, async (req, res, next) => {
  try {
    const matchId = String(req.params.id);
    const uid = req.user!.uid;
    const matchSnap = await db.doc(`matches/${matchId}`).get();
    if (!matchSnap.exists) throw notFound('Match not found');
    const m = matchSnap.data()!;

    const [user, lock] = await Promise.all([
      db.doc(`users/${uid}`).get(),
      db.doc(`tournaments/${m.tournamentId}/regLocks/${uid}`).get(),
    ]);
    if (user.data()?.banned) throw forbidden();
    if (!lock.exists) throw forbidden('Only approved participants can see the room');
    const reg = await db.doc(`registrations/${lock.data()!.registrationId}`).get();
    if (!reg.exists || reg.data()!.status !== 'approved' || !(reg.data()!.participantIds as string[]).includes(uid)) {
      throw forbidden('Only approved participants can see the room');
    }
    if (['completed', 'cancelled'].includes(m.status)) throw forbidden('This match is over, so its room is closed');
    if (!roomAvailable(m)) throw forbidden('The room has not been published yet');

    const cred = await db.doc(`roomCredentials/${matchId}`).get();
    if (!cred.exists) throw notFound('The room has not been published yet');

    await db.collection('roomAccessLogs').add({ matchId, uid, at: FieldValue.serverTimestamp() });
    logger.info({ matchId, uid }, 'room credentials read');
    res.setHeader('Cache-Control', 'no-store');
    res.json({ roomId: cred.data()!.roomId, roomPassword: cred.data()!.roomPassword });
  } catch (e) { next(e); }
});
