import { Router } from 'express';
import { Timestamp } from 'firebase-admin/firestore';
import { ZERO_STAT, addStat, avgPlacement, contributionOf, periodKeysFor, type ComputedEntry, type Stat } from '@void/shared';
import { db } from '../../lib/firebaseAdmin.js';
import { audit } from '../../lib/audit.js';
import { env } from '../../config/env.js';

export const adminLeaderboardsRouter = Router();

/**
 * Drift repair. Recomputes every leaderboard row, event standing and lifetime stat from the PUBLISHED results only,
 * then replaces the stored rows. Use if a publish was interrupted or numbers ever look wrong.
 * Avoid running it while someone is publishing results.
 */
adminLeaderboardsRouter.post('/rebuild', async (req, res, next) => {
  try {
    const rows = new Map<string, { name: string; stat: Stat }>();   // full doc path -> row
    const players = new Map<string, Stat>(); const teams = new Map<string, Stat>();
    const bump = (path: string, name: string, d: Stat) => { const r = rows.get(path) ?? { name, stat: ZERO_STAT }; rows.set(path, { name, stat: addStat(r.stat, d) }); };

    const matches = await db.collection('matches').where('resultsStatus', '==', 'published').get();
    for (const m of matches.docs) {
      const periods = periodKeysFor((m.data().startsAt as Timestamp).toDate(), env.TIMEZONE);
      const entries = await db.collection(`matchResults/${m.id}/entries`).get();
      for (const d of entries.docs) {
        if (d.data().removed) continue;
        const c = contributionOf(d.data() as unknown as ComputedEntry, periods);
        bump(`standings/${m.data().tournamentId}/entries/${c.registrationId}`, c.teamName, c.team);
        for (const k of ['weekly', 'monthly', 'overall'] as const) {
          if (c.teamId) bump(`leaderboards/${periods[k]}_team/entries/${c.teamId}`, c.teamName, c.team);
          c.players.forEach((p) => bump(`leaderboards/${periods[k]}_player/entries/${p.uid}`, p.name, p.stat));
        }
        if (c.teamId) teams.set(c.teamId, addStat(teams.get(c.teamId) ?? ZERO_STAT, c.team));
        c.players.forEach((p) => players.set(p.uid, addStat(players.get(p.uid) ?? ZERO_STAT, p.stat)));
      }
    }

    // Collect current stored rows so stale ones are removed, and stale player stats are zeroed.
    const stale: FirebaseFirestore.DocumentReference[] = []; const stalePlayers = new Set<string>();
    for (const board of await db.collection('leaderboards').listDocuments()) {
      for (const sub of await board.listCollections()) {
        (await sub.get()).docs.forEach((d) => { stale.push(d.ref); if (board.id === 'ALL_player') stalePlayers.add(d.id); });
      }
    }
    for (const t of await db.collection('standings').listDocuments()) (await t.collection('entries').get()).docs.forEach((d) => stale.push(d.ref));

    const ops: ((b: FirebaseFirestore.WriteBatch) => void)[] = [];
    stale.forEach((r) => ops.push((b) => b.delete(r)));
    rows.forEach((v, path) => ops.push((b) => b.set(db.doc(path), { name: v.name, ...v.stat, avgPlacement: avgPlacement(v.stat) })));
    stalePlayers.forEach((uid) => { if (!players.has(uid)) players.set(uid, ZERO_STAT); });
    players.forEach((s, uid) => ops.push((b) => { b.set(db.doc(`users/${uid}`), { stats: s }, { merge: true }); b.set(db.doc(`users/${uid}/public/profile`), { stats: s }, { merge: true }); }));
    teams.forEach((s, id) => ops.push((b) => { b.set(db.doc(`teams/${id}`), { stats: s }, { merge: true }); }));
    // Deletes are applied before writes because they come first in the list; each batch is capped well below 500.
    for (let i = 0; i < ops.length; i += 400) { const b = db.batch(); ops.slice(i, i + 400).forEach((f) => f(b)); await b.commit(); }

    await audit(req.user!, 'leaderboards.rebuilt', { type: 'system', id: 'leaderboards' }, `Rebuilt from ${matches.size} published matches`);
    res.json({ matches: matches.size, rows: rows.size });
  } catch (e) { next(e); }
});
