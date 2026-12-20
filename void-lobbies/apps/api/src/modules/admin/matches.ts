import { Router } from 'express';
import { z } from 'zod';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { MATCH_STATUSES, matchInputSchema, roomInputSchema, type MatchInput, type RoomInput } from '@void/shared';
import { db } from '../../lib/firebaseAdmin.js';
import { validateBody } from '../../middleware/validate.js';
import { audit } from '../../lib/audit.js';
import { badRequest, conflict, notFound } from '../../lib/errors.js';
import { publicMatch } from '../matches/shared.js';

export const adminMatchesRouter = Router();

const ALLOWED: Record<string, string[]> = {
  scheduled: ['live', 'cancelled'],
  room_published: ['live', 'cancelled'],
  live: ['completed', 'cancelled'],
  completed: [],
  cancelled: ['scheduled'],
};

adminMatchesRouter.get('/', async (req, res, next) => {
  try {
    const tournamentId = String(req.query.tournamentId ?? '');
    if (!tournamentId) throw badRequest('tournamentId is required');
    const snap = await db.collection('matches').where('tournamentId', '==', tournamentId).orderBy('matchNumber').limit(60).get();
    res.json(snap.docs.map((d) => ({ ...publicMatch(d.id, d.data()), hasRoom: !!d.data().hasRoom, roomPublished: !!d.data().roomPublished, roomPublishAt: d.data().roomPublishAt?.toDate().toISOString() ?? null })));
  } catch (e) { next(e); }
});

async function validateAgainstEvent(input: MatchInput, ignoreMatchId?: string) {
  const t = await db.doc(`tournaments/${input.tournamentId}`).get();
  if (!t.exists) throw notFound('Event not found');
  const ev = t.data()!;
  if (input.matchNumber > ev.matchCount) throw badRequest(`This event has ${ev.matchCount} matches. Raise the match count first.`);
  if (!(ev.maps as string[]).includes(input.map)) throw badRequest('Choose one of the maps configured for this event');
  const dup = await db.collection('matches').where('tournamentId', '==', input.tournamentId).where('matchNumber', '==', input.matchNumber).get();
  if (dup.docs.some((d) => d.id !== ignoreMatchId)) throw conflict(`Match ${input.matchNumber} already exists for this event`);
  return ev;
}

adminMatchesRouter.post('/', validateBody(matchInputSchema), async (req, res, next) => {
  try {
    const input = req.body as MatchInput;
    const ev = await validateAgainstEvent(input);
    const ref = db.collection('matches').doc();
    await ref.set({
      tournamentId: input.tournamentId, kind: ev.kind, matchNumber: input.matchNumber, name: input.name ?? `Match ${input.matchNumber}`,
      map: input.map, startsAt: Timestamp.fromDate(new Date(input.startsAt)), lobby: input.lobby ?? null, status: 'scheduled',
      hasRoom: false, roomPublished: false, roomPublishAt: null, resultsStatus: 'none', resultsVersion: 0,
      createdBy: req.user!.uid, createdAt: FieldValue.serverTimestamp(),
    });
    await audit(req.user!, 'match.created', { type: 'match', id: ref.id }, `Created match ${input.matchNumber} for "${ev.name}"`);
    res.status(201).json({ id: ref.id });
  } catch (e) { next(e); }
});

adminMatchesRouter.patch('/:id', validateBody(matchInputSchema), async (req, res, next) => {
  try {
    const ref = db.doc(`matches/${String(req.params.id)}`);
    const snap = await ref.get();
    if (!snap.exists) throw notFound('Match not found');
    const input = req.body as MatchInput;
    if (input.tournamentId !== snap.data()!.tournamentId) throw badRequest('A match cannot move to another event');
    if (snap.data()!.resultsStatus === 'published') throw conflict('Results are published. Correct results instead of editing the match.');
    await validateAgainstEvent(input, ref.id);
    await ref.update({
      matchNumber: input.matchNumber, name: input.name ?? `Match ${input.matchNumber}`, map: input.map,
      startsAt: Timestamp.fromDate(new Date(input.startsAt)), lobby: input.lobby ?? null, updatedAt: FieldValue.serverTimestamp(),
    });
    await audit(req.user!, 'match.updated', { type: 'match', id: ref.id }, `Edited match ${input.matchNumber}`);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

const statusSchema = z.object({ status: z.enum(MATCH_STATUSES) });
adminMatchesRouter.post('/:id/status', validateBody(statusSchema), async (req, res, next) => {
  try {
    const ref = db.doc(`matches/${String(req.params.id)}`);
    const { status } = req.body as z.infer<typeof statusSchema>;
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) throw notFound('Match not found');
      const from = snap.data()!.status as string;
      if (!(ALLOWED[from] ?? []).includes(status)) throw conflict(`Cannot move a ${from.replace('_', ' ')} match to ${status}`);
      tx.update(ref, { status, updatedAt: FieldValue.serverTimestamp() });
    });
    await audit(req.user!, `match.${status}`, { type: 'match', id: ref.id }, `Match status set to ${status}`);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

// ---- room credentials (admin side) ----
adminMatchesRouter.get('/:id/room', async (req, res, next) => {
  try {
    const snap = await db.doc(`roomCredentials/${String(req.params.id)}`).get();
    res.setHeader('Cache-Control', 'no-store');
    if (!snap.exists) return res.json(null);
    const d = snap.data()!;
    res.json({ roomId: d.roomId, roomPassword: d.roomPassword, publishAt: d.publishAt?.toDate().toISOString() ?? null, published: !!d.published });
  } catch (e) { next(e); }
});

/** Create or edit credentials. Editing a published room keeps it published, so players always see the latest values. */
adminMatchesRouter.put('/:id/room', validateBody(roomInputSchema), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const input = req.body as RoomInput;
    const mRef = db.doc(`matches/${id}`);
    const cRef = db.doc(`roomCredentials/${id}`);
    const publishAt = input.publishAt ? Timestamp.fromDate(new Date(input.publishAt)) : null;
    await db.runTransaction(async (tx) => {
      const m = await tx.get(mRef);
      if (!m.exists) throw notFound('Match not found');
      const cur = await tx.get(cRef);
      tx.set(cRef, {
        roomId: input.roomId, roomPassword: input.roomPassword, publishAt, published: cur.data()?.published ?? false,
        updatedBy: req.user!.uid, updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });
      tx.update(mRef, { hasRoom: true, roomPublishAt: publishAt });
    });
    // Never write the credentials themselves into the audit log.
    await audit(req.user!, 'room.saved', { type: 'match', id }, 'Room credentials saved', { scheduled: !!publishAt });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

adminMatchesRouter.post('/:id/room/publish', async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const mRef = db.doc(`matches/${id}`), cRef = db.doc(`roomCredentials/${id}`);
    await db.runTransaction(async (tx) => {
      const [m, c] = await Promise.all([tx.get(mRef), tx.get(cRef)]);
      if (!m.exists) throw notFound('Match not found');
      if (!c.exists) throw conflict('Add the room ID and password first');
      tx.update(cRef, { published: true, publishedBy: req.user!.uid, publishedAt: FieldValue.serverTimestamp() });
      tx.update(mRef, { roomPublished: true, ...(m.data()!.status === 'scheduled' ? { status: 'room_published' } : {}) });
    });
    await audit(req.user!, 'room.published', { type: 'match', id }, 'Room credentials published');
    res.json({ ok: true });
  } catch (e) { next(e); }
});

adminMatchesRouter.post('/:id/room/hide', async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const mRef = db.doc(`matches/${id}`), cRef = db.doc(`roomCredentials/${id}`);
    await db.runTransaction(async (tx) => {
      const [m, c] = await Promise.all([tx.get(mRef), tx.get(cRef)]);
      if (!m.exists || !c.exists) throw notFound('No room saved for this match');
      // Hiding also cancels any scheduled auto-publish so it cannot reappear on its own.
      tx.update(cRef, { published: false, publishAt: null });
      tx.update(mRef, { roomPublished: false, roomPublishAt: null, ...(m.data()!.status === 'room_published' ? { status: 'scheduled' } : {}) });
    });
    await audit(req.user!, 'room.hidden', { type: 'match', id }, 'Room credentials hidden');
    res.json({ ok: true });
  } catch (e) { next(e); }
});
