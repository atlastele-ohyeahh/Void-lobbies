import { Router } from 'express';
import { Timestamp } from 'firebase-admin/firestore';
import { db } from '../../lib/firebaseAdmin.js';
import { requireAuth } from '../../middleware/auth.js';
import { serialize } from '../../lib/serialize.js';
import { publicTournament } from '../tournaments/routes.js';
import { publicMatch } from '../matches/shared.js';

export const dashboardRouter = Router();

/** One request for the home screen. Bounded reads: a few registrations, their matches, and small public lists. */
dashboardRouter.get('/', requireAuth, async (req, res, next) => {
  try {
    const uid = req.user!.uid;
    const regs = await db.collection('registrations').where('participantIds', 'array-contains', uid).orderBy('createdAt', 'desc').limit(20).get();
    const mine = regs.docs.map((d) => ({ id: d.id, ...d.data() })).filter((r: FirebaseFirestore.DocumentData) => ['pending', 'approved'].includes(r.status));
    const eventIds = [...new Set(mine.map((r: FirebaseFirestore.DocumentData) => r.tournamentId as string))].slice(0, 5);

    const matchSnaps = await Promise.all(eventIds.map((id) => db.collection('matches').where('tournamentId', '==', id).orderBy('matchNumber').limit(30).get()));
    const now = Date.now();
    const myMatches = matchSnaps.flatMap((s) => s.docs).filter((d) => mine.some((r: FirebaseFirestore.DocumentData) => r.tournamentId === d.data().tournamentId && r.status === 'approved'));
    const next = myMatches.filter((d) => d.data().status !== 'cancelled' && d.data().status !== 'completed' && (d.data().startsAt as Timestamp).toMillis() > now - 3 * 3600_000)
      .sort((a, b) => a.data().startsAt.toMillis() - b.data().startsAt.toMillis())[0];
    const recent = myMatches.filter((d) => d.data().resultsStatus === 'published').sort((a, b) => b.data().startsAt.toMillis() - a.data().startsAt.toMillis()).slice(0, 3);

    const [upcoming, announcements, top] = await Promise.all([
      db.collection('tournaments').where('status', '==', 'registration_open').orderBy('startsAt', 'asc').limit(12).get(),
      db.collection('announcements').where('status', '==', 'published').orderBy('publishedAt', 'desc').limit(3).get(),
      db.collection('leaderboards/ALL_player/entries').orderBy('points', 'desc').orderBy('wins', 'desc').orderBy('kills', 'desc').orderBy('avgPlacement', 'asc').limit(3).get(),
    ]);
    const evName = new Map(mine.map((r: FirebaseFirestore.DocumentData) => [r.tournamentId as string, r.tournamentName as string]));
    res.json(serialize({
      nextMatch: next ? { ...publicMatch(next.id, next.data()), eventName: evName.get(next.data().tournamentId) ?? '', kind: next.data().kind } : null,
      recentResults: recent.map((d) => ({ ...publicMatch(d.id, d.data()), eventName: evName.get(d.data().tournamentId) ?? '' })),
      myRegistrations: mine.slice(0, 5).map((r: FirebaseFirestore.DocumentData) => ({ id: r.id, tournamentId: r.tournamentId, tournamentName: r.tournamentName, kind: r.kind, status: r.status })),
      upcomingTournaments: upcoming.docs.filter((d) => d.data().kind === 'tournament').map((d) => publicTournament(d.id, d.data())).slice(0, 3),
      upcomingScrims: upcoming.docs.filter((d) => d.data().kind === 'scrim').map((d) => publicTournament(d.id, d.data())).slice(0, 3),
      announcements: announcements.docs.map((d) => ({ id: d.id, title: d.data().title, type: d.data().type, publishedAt: d.data().publishedAt })),
      leaderboard: top.docs.map((d, i) => ({ rank: i + 1, id: d.id, name: d.data().name, points: d.data().points })),
    }));
  } catch (e) { next(e); }
});

/** Completed events with winners, for the History page. */
dashboardRouter.get('/history', async (_req, res, next) => {
  try {
    const snap = await db.collection('tournaments').where('status', '==', 'completed').orderBy('startsAt', 'desc').limit(30).get();
    res.setHeader('Cache-Control', 'public, max-age=60');
    res.json(serialize(snap.docs.map((d) => ({ ...publicTournament(d.id, d.data()) }))));
  } catch (e) { next(e); }
});
