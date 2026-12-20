import { Router } from 'express';
import { z } from 'zod';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { MODE_TEAM_SIZE, registrationCreateSchema } from '@void/shared';
import { db } from '../../lib/firebaseAdmin.js';
import { requireAuth } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { authLimiter } from '../../middleware/rateLimit.js';
import { badRequest, conflict, forbidden, notFound } from '../../lib/errors.js';
import { serialize } from '../../lib/serialize.js';

export const registrationsRouter = Router();
export const eventRegistrationsRouter = Router({ mergeParams: true });

/**
 * Register for an event. Everything is validated here, in one transaction:
 * window, status, capacity, team ownership, roster size, banned players and one-registration-per-player locks.
 */
eventRegistrationsRouter.post('/', requireAuth, authLimiter, validateBody(registrationCreateSchema), async (req, res, next) => {
  try {
    const me = req.user!.uid;
    const tournamentId = String((req.params as Record<string, string>).id);
    const body = req.body as z.infer<typeof registrationCreateSchema>;
    const tRef = db.doc(`tournaments/${tournamentId}`);
    const regRef = db.collection('registrations').doc();

    await db.runTransaction(async (tx) => {
      const tSnap = await tx.get(tRef);
      if (!tSnap.exists) throw notFound('Event not found');
      const t = tSnap.data()!;
      const now = Date.now();
      if (t.status !== 'registration_open') throw conflict('Registration is not open for this event');
      if (now < (t.registrationOpensAt as Timestamp).toMillis() || now > (t.registrationClosesAt as Timestamp).toMillis()) {
        throw conflict('Registration is outside its opening window');
      }
      if ((t.registeredCount ?? 0) >= t.maxParticipants) throw conflict('This event is full');

      const size = MODE_TEAM_SIZE[t.mode as keyof typeof MODE_TEAM_SIZE];
      let teamRef: FirebaseFirestore.DocumentReference | null = null;
      let team: FirebaseFirestore.DocumentData | null = null;
      let uids: string[];

      if (t.mode === 'solo') {
        uids = [me];
      } else {
        if (!body.teamId) throw badRequest('Choose a team to register with');
        teamRef = db.doc(`teams/${body.teamId}`);
        const ts = await tx.get(teamRef);
        if (!ts.exists) throw notFound('Team not found');
        team = ts.data()!;
        if (team.captainId !== me) throw forbidden('Only the team captain can register the team');
        uids = body.participantUids ?? (team.memberIds as string[]);
        if (new Set(uids).size !== uids.length) throw badRequest('A player is listed twice');
        if (uids.length !== size) throw badRequest(`${t.mode === 'duo' ? 'Duo' : 'Squad'} events need exactly ${size} players`);
        if (!uids.every((u) => (team!.memberIds as string[]).includes(u))) throw badRequest('Every participant must be in the team');
        if (!uids.includes(me)) throw badRequest('The captain must be one of the participants');
      }

      const userSnaps = await Promise.all(uids.map((u) => tx.get(db.doc(`users/${u}`))));
      const lockSnaps = await Promise.all(uids.map((u) => tx.get(db.doc(`tournaments/${tournamentId}/regLocks/${u}`))));
      const participants = userSnaps.map((s, i) => {
        if (!s.exists || s.data()!.banned) throw conflict('A selected player cannot be registered');
        if (lockSnaps[i]!.exists) throw conflict(`${s.data()!.displayName} is already registered for this event`);
        return { uid: s.id, name: s.data()!.displayName as string, ffUid: s.data()!.ffUid as string };
      });

      const nowTs = FieldValue.serverTimestamp();
      tx.set(regRef, {
        tournamentId, tournamentName: t.name, kind: t.kind, mode: t.mode, teamId: body.teamId ?? null,
        teamName: team?.name ?? null, participantIds: uids, captainId: me, participants, status: 'pending',
        createdAt: nowTs,
      });
      uids.forEach((u) => tx.set(db.doc(`tournaments/${tournamentId}/regLocks/${u}`), { registrationId: regRef.id }));
      tx.update(tRef, { registeredCount: FieldValue.increment(1) });
      if (teamRef) tx.update(teamRef, { lockedRegistrations: FieldValue.increment(1) });
    });
    res.status(201).json({ id: regRef.id, status: 'pending' });
  } catch (e) { next(e); }
});

registrationsRouter.get('/mine', requireAuth, async (req, res, next) => {
  try {
    const q = await db.collection('registrations').where('participantIds', 'array-contains', req.user!.uid)
      .orderBy('createdAt', 'desc').limit(50).get();
    res.json(serialize(q.docs.map((d) => {
      const r = d.data();
      return { id: d.id, tournamentId: r.tournamentId, tournamentName: r.tournamentName, kind: r.kind, mode: r.mode,
        teamName: r.teamName, status: r.status, captainId: r.captainId, createdAt: r.createdAt };
    })));
  } catch (e) { next(e); }
});

/** Cancel own registration (captain, or the player in solo) while the event has not started. Frees locks and capacity. */
registrationsRouter.delete('/:id', requireAuth, async (req, res, next) => {
  try {
    const ref = db.doc(`registrations/${String(req.params.id)}`);
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) throw notFound('Registration not found');
      const r = snap.data()!;
      if (r.captainId !== req.user!.uid) throw forbidden('Only the captain can cancel this registration');
      if (!['pending', 'approved'].includes(r.status)) throw conflict('This registration is already closed');
      const tRef = db.doc(`tournaments/${r.tournamentId}`);
      const tSnap = await tx.get(tRef);
      if (tSnap.exists && Date.now() >= (tSnap.data()!.startsAt as Timestamp).toMillis()) {
        throw conflict('The event has started. Contact an admin to withdraw.');
      }
      tx.update(ref, { status: 'cancelled', cancelledAt: FieldValue.serverTimestamp() });
      (r.participantIds as string[]).forEach((u) => tx.delete(db.doc(`tournaments/${r.tournamentId}/regLocks/${u}`)));
      if (tSnap.exists) {
        tx.update(tRef, {
          registeredCount: FieldValue.increment(-1),
          ...(r.status === 'approved' ? { approvedCount: FieldValue.increment(-1) } : {}),
        });
      }
      if (r.teamId) tx.update(db.doc(`teams/${r.teamId}`), { lockedRegistrations: FieldValue.increment(-1) });
      // Phase 6: also free the assigned slot here.
    });
    res.json({ ok: true });
  } catch (e) { next(e); }
});
