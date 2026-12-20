import { Router } from 'express';
import { z } from 'zod';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { DEFAULT_SCORING, EVENT_STATUSES, tournamentInputSchema, type TournamentInput } from '@void/shared';
import { bucket, db } from '../../lib/firebaseAdmin.js';
import { validateBody } from '../../middleware/validate.js';
import { audit } from '../../lib/audit.js';
import { badRequest, conflict, notFound } from '../../lib/errors.js';
import { publicTournament } from '../tournaments/routes.js';

export const adminTournamentsRouter = Router();

const ALLOWED: Record<string, string[]> = {
  draft: ['registration_open', 'archived'],
  registration_open: ['registration_closed', 'live', 'archived'],
  registration_closed: ['registration_open', 'live', 'archived'],
  live: ['completed'],
  completed: ['archived'],
  archived: [],
};

async function toDoc(input: TournamentInput, isCreate: boolean) {
  let bannerURL: string | null | undefined;
  if (input.bannerPath) {
    const [exists] = await bucket.file(input.bannerPath).exists();
    if (!exists) throw badRequest('Banner upload not found. Upload it again.');
    bannerURL = `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(input.bannerPath)}?alt=media`;
  } else if (input.bannerPath === null) bannerURL = null;
  const { bannerPath: _bp, scoring, ...rest } = input;
  return {
    ...rest,
    nameLower: input.name.toLowerCase(),
    registrationOpensAt: Timestamp.fromDate(new Date(input.registrationOpensAt)),
    registrationClosesAt: Timestamp.fromDate(new Date(input.registrationClosesAt)),
    startsAt: Timestamp.fromDate(new Date(input.startsAt)),
    ...(scoring ? { scoring } : isCreate ? { scoring: DEFAULT_SCORING } : {}),
    ...(bannerURL !== undefined ? { bannerURL } : {}),
  };
}

adminTournamentsRouter.get('/', async (req, res, next) => {
  try {
    const kind = req.query.kind === 'scrim' ? 'scrim' : 'tournament';
    const q = await db.collection('tournaments').where('kind', '==', kind).orderBy('startsAt', 'desc').limit(100).get();
    res.json(q.docs.map((d) => ({ ...publicTournament(d.id, d.data()) })));
  } catch (e) { next(e); }
});

adminTournamentsRouter.post('/', validateBody(tournamentInputSchema), async (req, res, next) => {
  try {
    const input = req.body as TournamentInput;
    const doc = await toDoc(input, true);
    const ref = db.collection('tournaments').doc();
    await ref.set({
      ...doc, status: 'draft', registeredCount: 0, approvedCount: 0, winners: null,
      createdBy: req.user!.uid, createdAt: FieldValue.serverTimestamp(),
    });
    await audit(req.user!, 'tournament.created', { type: 'tournament', id: ref.id }, `Created ${input.kind} "${input.name}"`);
    res.status(201).json({ id: ref.id });
  } catch (e) { next(e); }
});

adminTournamentsRouter.patch('/:id', validateBody(tournamentInputSchema), async (req, res, next) => {
  try {
    const ref = db.doc(`tournaments/${String(req.params.id)}`);
    const snap = await ref.get();
    if (!snap.exists) throw notFound('Event not found');
    const cur = snap.data()!;
    const input = req.body as TournamentInput;
    if (input.maxParticipants < (cur.registeredCount ?? 0)) throw conflict('Capacity cannot be lower than the current registrations');
    if (input.mode !== cur.mode && (cur.registeredCount ?? 0) > 0) throw conflict('The game mode cannot change after players registered');
    await ref.update({ ...(await toDoc(input, false)), updatedAt: FieldValue.serverTimestamp() });
    await audit(req.user!, 'tournament.updated', { type: 'tournament', id: ref.id }, `Edited "${input.name}"`);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

const statusSchema = z.object({ status: z.enum(EVENT_STATUSES) });
/** Single door for lifecycle changes: open/close registration, go live, complete, archive. */
adminTournamentsRouter.post('/:id/status', validateBody(statusSchema), async (req, res, next) => {
  try {
    const ref = db.doc(`tournaments/${String(req.params.id)}`);
    const { status } = req.body as z.infer<typeof statusSchema>;
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) throw notFound('Event not found');
      const from = snap.data()!.status as string;
      if (!(ALLOWED[from] ?? []).includes(status)) throw conflict(`Cannot move from ${from.replace('_', ' ')} to ${status.replace('_', ' ')}`);
      tx.update(ref, { status, updatedAt: FieldValue.serverTimestamp() });
    });
    if (status === 'completed') {
      // Snapshot winners from the final standings so history never changes if rankings change later.
      const top = await db.collection(`standings/${ref.id}/entries`).orderBy('points', 'desc').orderBy('wins', 'desc').orderBy('kills', 'desc').orderBy('avgPlacement', 'asc').limit(2).get();
      // Event MVP: the player named MVP in the most published matches, then most MVP-match kills.
      const ms = await db.collection('matches').where('tournamentId', '==', ref.id).where('resultsStatus', '==', 'published').get();
      const sums = await Promise.all(ms.docs.map((m) => db.doc(`matchResults/${m.id}`).get()));
      const tally = new Map<string, { name: string; n: number; kills: number }>();
      sums.forEach((x) => { const v = x.data()?.mvp; if (!v) return; const t = tally.get(v.uid) ?? { name: v.name, n: 0, kills: 0 }; t.n += 1; t.kills += v.kills; tally.set(v.uid, t); });
      const best = [...tally.values()].sort((a, b) => b.n - a.n || b.kills - a.kills)[0] ?? null;
      await ref.update({ winners: { first: top.docs[0] ? { name: top.docs[0].data().name, points: top.docs[0].data().points } : null, second: top.docs[1] ? { name: top.docs[1].data().name, points: top.docs[1].data().points } : null, mvp: best ? { name: best.name, mvpMatches: best.n } : null } });
    }
    await audit(req.user!, `tournament.${status}`, { type: 'tournament', id: ref.id }, `Status set to ${status}`);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

// ---- scoring configuration ----
import { scoringConfigSchema } from '@void/shared';

adminTournamentsRouter.get('/:id/scoring', async (req, res, next) => {
  try {
    const snap = await db.doc(`tournaments/${String(req.params.id)}`).get();
    if (!snap.exists) throw notFound('Event not found');
    res.json(snap.data()!.scoring ?? DEFAULT_SCORING);
  } catch (e) { next(e); }
});

/** Locked once any match has published results, so published points always match the rules they were scored under. */
adminTournamentsRouter.put('/:id/scoring', validateBody(scoringConfigSchema), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const ref = db.doc(`tournaments/${id}`);
    if (!(await ref.get()).exists) throw notFound('Event not found');
    const published = await db.collection('matches').where('tournamentId', '==', id).where('resultsStatus', '==', 'published').limit(1).get();
    if (!published.empty) throw conflict('Scoring is locked because results are already published for this event.');
    await ref.update({ scoring: req.body, updatedAt: FieldValue.serverTimestamp() });
    await audit(req.user!, 'scoring.updated', { type: 'tournament', id }, 'Scoring rules changed');
    res.json({ ok: true });
  } catch (e) { next(e); }
});
