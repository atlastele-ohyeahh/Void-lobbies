import { Router } from 'express';
import { db } from '../../lib/firebaseAdmin.js';

export const adminOverviewRouter = Router();

/** Uses count() aggregations: one billed read per 1000 index entries instead of reading every document. */
adminOverviewRouter.get('/', async (_req, res, next) => {
  try {
    const c = async (q: FirebaseFirestore.Query) => (await q.count().get()).data().count;
    const [users, teams, tournaments, activeScrims, upcoming, completed, pending] = await Promise.all([
      c(db.collection('users')), c(db.collection('teams')),
      c(db.collection('tournaments').where('kind', '==', 'tournament')),
      c(db.collection('tournaments').where('kind', '==', 'scrim').where('status', 'in', ['registration_open', 'registration_closed', 'live'])),
      c(db.collection('matches').where('status', '==', 'scheduled')),
      c(db.collection('matches').where('status', '==', 'completed')),
      c(db.collection('registrations').where('status', '==', 'pending')),
    ]);
    res.json({ users, teams, tournaments, activeScrims, upcomingMatches: upcoming, completedMatches: completed, pendingRegistrations: pending });
  } catch (e) { next(e); }
});
