import { Router } from 'express';
import { z } from 'zod';
import { FieldValue } from 'firebase-admin/firestore';
import { resultsInputSchema, type ResultsInput } from '@void/shared';
import { db } from '../../lib/firebaseAdmin.js';
import { validateBody } from '../../middleware/validate.js';
import { audit } from '../../lib/audit.js';
import { badRequest, conflict, notFound } from '../../lib/errors.js';
import { serialize } from '../../lib/serialize.js';
import { notifyUsers } from '../../lib/notify.js';
import { applyMatchResults, compute, historyRows, loadRegInfos, loadScoring, writeEntries } from '../results/service.js';

export const adminResultsRouter = Router({ mergeParams: true });
const mid = (req: { params: Record<string, string> }) => String(req.params.id);

async function getMatch(id: string) {
  const m = await db.doc(`matches/${id}`).get();
  if (!m.exists) throw notFound('Match not found');
  if (m.data()!.status === 'cancelled') throw conflict('This match is cancelled');
  return m.data()!;
}

/** Everything the entry form needs: approved registrations, current scoring, and any saved draft or published rows. */
adminResultsRouter.get('/', async (req, res, next) => {
  try {
    const id = mid(req as never);
    const m = await getMatch(id);
    const [regs, { config }, sum, entries] = await Promise.all([
      loadRegInfos(m.tournamentId), loadScoring(m.tournamentId),
      db.doc(`matchResults/${id}`).get(), db.collection(`matchResults/${id}/entries`).get(),
    ]);
    res.json(serialize({
      status: m.resultsStatus ?? 'none', version: sum.data()?.version ?? 0, scoring: config, mvp: sum.data()?.mvp ?? null,
      registrations: [...regs.values()],
      entries: entries.docs.map((d) => d.data()).filter((e) => !e.removed)
        .map((e) => ({ registrationId: e.registrationId, placement: e.placement, players: e.players.map((p: { uid: string; kills: number }) => ({ uid: p.uid, kills: p.kills })) })),
    }));
  } catch (e) { next(e); }
});

/** Save a draft. Draft results are invisible to players and do not touch any leaderboard. */
adminResultsRouter.put('/', validateBody(resultsInputSchema), async (req, res, next) => {
  try {
    const id = mid(req as never);
    const m = await getMatch(id);
    if (m.resultsStatus === 'published') throw conflict('These results are published. Use "Correct results" so the change is recorded.');
    const body = req.body as ResultsInput;
    const [regs, { config }] = await Promise.all([loadRegInfos(m.tournamentId), loadScoring(m.tournamentId)]);
    const { entries, mvp } = compute(body.entries, regs, config);
    await writeEntries(id, entries);
    await db.doc(`matchResults/${id}`).set({ status: 'draft', mvp, updatedAt: FieldValue.serverTimestamp(), updatedBy: req.user!.uid, version: FieldValue.increment(0) }, { merge: true });
    await db.doc(`matches/${id}`).update({ resultsStatus: 'draft' });
    await audit(req.user!, 'results.saved', { type: 'match', id }, `Saved draft results (${entries.length} teams)`);
    res.json({ entries, mvp });
  } catch (e) { next(e); }
});

/** Publish the saved draft: players see it and leaderboards update. */
adminResultsRouter.post('/publish', async (req, res, next) => {
  try {
    const id = mid(req as never);
    const m = await getMatch(id);
    const sumRef = db.doc(`matchResults/${id}`);
    const sum = await sumRef.get();
    const entries = await db.collection(`matchResults/${id}/entries`).get();
    if (!sum.exists || entries.empty) throw badRequest('Save results before publishing');
    const first = m.resultsStatus !== 'published';
    await applyMatchResults(id);
    await sumRef.set({ status: 'published', version: first ? 1 : (sum.data()!.version ?? 1), publishedAt: FieldValue.serverTimestamp(), publishedBy: req.user!.uid }, { merge: true });
    await db.doc(`matches/${id}`).update({ resultsStatus: 'published', status: 'completed', roomPublished: false });
    if (first) await db.collection('resultHistory').add({ matchId: id, version: 1, changedBy: req.user!.uid, changedAt: FieldValue.serverTimestamp(), reason: 'Initial publish', before: [], after: historyRows(entries.docs.map((d) => d.data())) });
    await audit(req.user!, 'results.published', { type: 'match', id }, `Published results for match ${m.matchNumber}`);
    if (first) {
      const uids = entries.docs.flatMap((d) => (d.data().players as { uid: string }[]).map((p) => p.uid));
      const t = await db.doc(`tournaments/${m.tournamentId}`).get();
      await notifyUsers(uids, { type: 'result', title: 'Results published', body: `${m.name}, ${t.data()?.name ?? ''}`, link: `/${m.kind === 'scrim' ? 'scrims' : 'tournaments'}/${m.tournamentId}/results` });
    }
    res.json({ ok: true });
  } catch (e) { next(e); }
});

const correctSchema = resultsInputSchema.extend({ reason: z.string().trim().min(5, 'Give a reason for the correction').max(300) });

/** Correct published results. Leaderboards change by the difference only, and the before/after is kept. */
adminResultsRouter.post('/correct', validateBody(correctSchema), async (req, res, next) => {
  try {
    const id = mid(req as never);
    const m = await getMatch(id);
    if (m.resultsStatus !== 'published') throw conflict('Only published results can be corrected');
    const body = req.body as z.infer<typeof correctSchema>;
    const [regs, { config }, sum, before] = await Promise.all([
      loadRegInfos(m.tournamentId), loadScoring(m.tournamentId), db.doc(`matchResults/${id}`).get(), db.collection(`matchResults/${id}/entries`).get(),
    ]);
    const { entries, mvp } = compute(body.entries, regs, config);
    const version = (sum.data()!.version ?? 1) + 1;
    await writeEntries(id, entries);
    await applyMatchResults(id);
    await db.doc(`matchResults/${id}`).set({ mvp, version, updatedAt: FieldValue.serverTimestamp(), updatedBy: req.user!.uid }, { merge: true });
    await db.collection('resultHistory').add({
      matchId: id, version, changedBy: req.user!.uid, changedAt: FieldValue.serverTimestamp(), reason: body.reason,
      before: historyRows(before.docs.map((d) => d.data())), after: historyRows(entries as unknown as FirebaseFirestore.DocumentData[]),
    });
    await audit(req.user!, 'results.corrected', { type: 'match', id }, `Corrected results for match ${m.matchNumber}: ${body.reason}`, { version });
    res.json({ ok: true, version });
  } catch (e) { next(e); }
});

adminResultsRouter.get('/history', async (req, res, next) => {
  try {
    const snap = await db.collection('resultHistory').where('matchId', '==', mid(req as never)).orderBy('changedAt', 'desc').limit(30).get();
    res.json(serialize(snap.docs.map((d) => ({ id: d.id, ...d.data() }))));
  } catch (e) { next(e); }
});
