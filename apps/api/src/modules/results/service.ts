import { FieldValue, Timestamp, type Transaction } from 'firebase-admin/firestore';
import {
  ZERO_STAT, addStat, avgPlacement, computeResults, contributionOf, diffStat, isZeroStat, periodKeysFor, sameContribution,
  scoringConfigSchema, type ComputedEntry, type Contribution, type RegInfo, type ResultEntryInput, type Stat,
} from '@void/shared';
import { db } from '../../lib/firebaseAdmin.js';
import { badRequest, conflict, notFound } from '../../lib/errors.js';
import { env } from '../../config/env.js';

const LOCK_MS = 2 * 60 * 1000;

export async function loadRegInfos(tournamentId: string): Promise<Map<string, RegInfo>> {
  const snap = await db.collection('registrations').where('tournamentId', '==', tournamentId).where('status', '==', 'approved').get();
  return new Map(snap.docs.map((d) => {
    const r = d.data();
    return [d.id, {
      registrationId: d.id, teamId: r.teamId ?? null, teamName: r.teamName ?? r.participants[0]?.name ?? 'Player',
      players: (r.participants as { uid: string; name: string }[]).map((p) => ({ uid: p.uid, name: p.name })),
    }];
  }));
}

export async function loadScoring(tournamentId: string) {
  const t = await db.doc(`tournaments/${tournamentId}`).get();
  if (!t.exists) throw notFound('Event not found');
  const parsed = scoringConfigSchema.safeParse(t.data()!.scoring);
  if (!parsed.success) throw badRequest('This event has no valid scoring configuration');
  return { tournament: t.data()!, config: parsed.data };
}

export function compute(inputs: ResultEntryInput[], regs: Map<string, RegInfo>, config: ReturnType<typeof scoringConfigSchema.parse>) {
  try { return computeResults(inputs, regs, config); }
  catch (e) { throw badRequest(e instanceof RangeError ? e.message : 'Invalid results'); }
}

/** Replace the stored entries with new values. Entries that were already published are marked `removed` (not deleted) so their effect can be reversed. */
export async function writeEntries(matchId: string, entries: ComputedEntry[]) {
  const col = db.collection(`matchResults/${matchId}/entries`);
  const existing = await col.get();
  const keep = new Set(entries.map((e) => e.registrationId));
  const batch = db.batch();
  existing.docs.forEach((d) => {
    if (keep.has(d.id)) return;
    if (d.data().applied) batch.update(d.ref, { removed: true }); else batch.delete(d.ref);
  });
  entries.forEach((e) => batch.set(col.doc(e.registrationId), { ...e, removed: false }, { merge: true }));
  await batch.commit();
}

const rowRef = (key: string, scope: 'player' | 'team', id: string) => db.doc(`leaderboards/${key}_${scope}/entries/${id}`);

function statOf(d?: FirebaseFirestore.DocumentData): Stat {
  return d ? { matches: d.matches ?? 0, points: d.points ?? 0, kills: d.kills ?? 0, wins: d.wins ?? 0, mvps: d.mvps ?? 0, placementSum: d.placementSum ?? 0 } : ZERO_STAT;
}
const inc = (d: Stat) => ({
  'stats.matches': FieldValue.increment(d.matches), 'stats.points': FieldValue.increment(d.points), 'stats.kills': FieldValue.increment(d.kills),
  'stats.wins': FieldValue.increment(d.wins), 'stats.mvps': FieldValue.increment(d.mvps), 'stats.placementSum': FieldValue.increment(d.placementSum),
});

/**
 * Applies ONE entry's change in a single transaction: leaderboard rows (weekly, monthly, overall; player and team),
 * the event standings row, and lifetime stats. The entry stores what it last contributed (`applied`),
 * so the change is `new - applied`. Running this twice, or after a crash, can never double count.
 */
async function applyEntry(matchId: string, tournamentId: string, entryId: string, periods: Contribution['periods']) {
  const eRef = db.doc(`matchResults/${matchId}/entries/${entryId}`);
  await db.runTransaction(async (tx: Transaction) => {
    const snap = await tx.get(eRef);
    if (!snap.exists) return;
    const e = snap.data()!;
    const prev = (e.applied ?? null) as Contribution | null;
    const next = e.removed ? null : contributionOf(e as unknown as ComputedEntry, periods);
    if (sameContribution(prev, next)) { if (e.removed) tx.delete(eRef); return; }
    const per = prev?.periods ?? next!.periods; // reverse using the periods originally credited
    const nextPer = next?.periods ?? per;

    type Target = { ref: FirebaseFirestore.DocumentReference; name: string; delta: Stat };
    const targets: Target[] = [];
    const push = (period: Contribution['periods'], scope: 'player' | 'team', id: string, name: string, delta: Stat) => {
      if (isZeroStat(delta)) return;
      (['weekly', 'monthly', 'overall'] as const).forEach((k) => targets.push({ ref: rowRef(period[k], scope, id), name, delta }));
    };
    const teamId = (next ?? prev)!.teamId;
    // If the credited period changed (not expected after publish), reverse the old rows and add to the new ones.
    const samePeriod = JSON.stringify(per) === JSON.stringify(nextPer);
    const teamStatOld = prev?.team ?? null, teamStatNew = next?.team ?? null;
    if (teamId) {
      if (samePeriod) push(nextPer, 'team', teamId, (next ?? prev)!.teamName, diffStat(teamStatNew, teamStatOld));
      else { push(per, 'team', teamId, prev!.teamName, diffStat(null, teamStatOld)); push(nextPer, 'team', teamId, next!.teamName, diffStat(teamStatNew, null)); }
    }
    const uids = new Set([...(prev?.players ?? []), ...(next?.players ?? [])].map((p) => p.uid));
    const playerDeltas: { uid: string; name: string; delta: Stat }[] = [];
    uids.forEach((uid) => {
      const o = prev?.players.find((p) => p.uid === uid), n = next?.players.find((p) => p.uid === uid);
      const name = (n ?? o)!.name;
      if (samePeriod) { const d = diffStat(n?.stat ?? null, o?.stat ?? null); push(nextPer, 'player', uid, name, d); playerDeltas.push({ uid, name, delta: d }); }
      else { push(per, 'player', uid, name, diffStat(null, o?.stat ?? null)); push(nextPer, 'player', uid, name, diffStat(n?.stat ?? null, null)); playerDeltas.push({ uid, name, delta: diffStat(n?.stat ?? null, o?.stat ?? null) }); }
    });

    const standRef = db.doc(`standings/${tournamentId}/entries/${entryId}`);
    const teamDoc = teamId ? db.doc(`teams/${teamId}`) : null;
    // ---- all reads first ----
    const [rows, standSnap, teamSnap] = await Promise.all([
      Promise.all(targets.map((t) => tx.get(t.ref))),
      tx.get(standRef),
      teamDoc ? tx.get(teamDoc) : Promise.resolve(null),
    ]);
    // ---- writes ----
    targets.forEach((t, i) => {
      const cur = rows[i]!.exists ? statOf(rows[i]!.data()) : ZERO_STAT;
      const upd = addStat(cur, t.delta);
      if (upd.matches <= 0) { if (rows[i]!.exists) tx.delete(t.ref); return; }
      tx.set(t.ref, { name: t.name, ...upd, avgPlacement: avgPlacement(upd) });
    });
    const sd = diffStat(teamStatNew, teamStatOld);
    const standNew = addStat(statOf(standSnap.data()), sd);
    if (standNew.matches <= 0) { if (standSnap.exists) tx.delete(standRef); }
    else tx.set(standRef, { name: (next ?? prev)!.teamName, ...standNew, avgPlacement: avgPlacement(standNew) });
    if (teamSnap?.exists && teamDoc) tx.update(teamDoc, inc(sd));
    playerDeltas.forEach(({ uid, delta }) => {
      if (isZeroStat(delta)) return;
      tx.set(db.doc(`users/${uid}`), { stats: nestedInc(delta) }, { merge: true });
      tx.set(db.doc(`users/${uid}/public/profile`), { stats: nestedInc(delta) }, { merge: true });
    });
    if (next) tx.update(eRef, { applied: next }); else tx.delete(eRef);
  });
}
const nestedInc = (d: Stat) => ({
  matches: FieldValue.increment(d.matches), points: FieldValue.increment(d.points), kills: FieldValue.increment(d.kills),
  wins: FieldValue.increment(d.wins), mvps: FieldValue.increment(d.mvps), placementSum: FieldValue.increment(d.placementSum),
});

/** Runs `fn` over items with limited concurrency. */
async function pool<T>(items: T[], size: number, fn: (x: T) => Promise<void>) {
  const q = [...items];
  await Promise.all(Array.from({ length: Math.min(size, q.length) }, async () => { for (let x = q.shift(); x; x = q.shift()) await fn(x); }));
}

/** Applies every changed entry of a match to leaderboards/standings. Safe to re-run after a failure. */
export async function applyMatchResults(matchId: string) {
  const mRef = db.doc(`matches/${matchId}`);
  // One apply at a time per match.
  await db.runTransaction(async (tx) => {
    const m = await tx.get(mRef);
    if (!m.exists) throw notFound('Match not found');
    const lock = m.data()!.resultsLock as Timestamp | undefined;
    if (lock && Date.now() - lock.toMillis() < LOCK_MS) throw conflict('Results for this match are being processed. Try again in a moment.');
    tx.update(mRef, { resultsLock: Timestamp.now() });
  });
  try {
    const m = (await mRef.get()).data()!;
    const periods = periodKeysFor((m.startsAt as Timestamp).toDate(), env.TIMEZONE);
    const entries = await db.collection(`matchResults/${matchId}/entries`).get();
    await pool(entries.docs.map((d) => d.id), 6, (id) => applyEntry(matchId, m.tournamentId, id, periods));
  } finally {
    await mRef.update({ resultsLock: FieldValue.delete() });
  }
}

export function historyRows(entries: FirebaseFirestore.DocumentData[]) {
  return entries.filter((e) => !e.removed).map((e) => ({ registrationId: e.registrationId, teamName: e.teamName, placement: e.placement, kills: e.teamKills, total: e.totalPoints }))
    .sort((a, b) => a.placement - b.placement);
}
