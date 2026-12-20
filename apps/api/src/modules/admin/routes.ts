import { Router } from 'express';
import { z } from 'zod';
import { FieldValue } from 'firebase-admin/firestore';
import { adminAuth, db } from '../../lib/firebaseAdmin.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { audit } from '../../lib/audit.js';
import { badRequest, notFound } from '../../lib/errors.js';
import { adminTournamentsRouter } from './tournaments.js';
import { adminRegistrationsRouter } from './registrations.js';
import { adminSlotsRouter } from './slots.js';
import { adminLogsRouter } from './logs.js';
import { adminOverviewRouter } from './overview.js';
import { adminMatchesRouter } from './matches.js';
import { adminResultsRouter } from './results.js';
import { adminLeaderboardsRouter } from './leaderboards.js';
import { adminAnnouncementsRouter } from './announcements.js';
import { adminPeopleRouter } from './people.js';

export const adminRouter = Router();
adminRouter.use(requireAuth, requireRole('admin', 'superadmin'));

adminRouter.use('/tournaments', adminTournamentsRouter);
adminRouter.use('/tournaments/:id/slots', adminSlotsRouter);
adminRouter.use('/registrations', adminRegistrationsRouter);
adminRouter.use('/logs', adminLogsRouter);
adminRouter.use('/matches', adminMatchesRouter);
adminRouter.use('/announcements', adminAnnouncementsRouter);
adminRouter.use('/', adminPeopleRouter);
adminRouter.use('/matches/:id/results', adminResultsRouter);
adminRouter.use('/leaderboards', requireRole('superadmin', 'admin'), adminLeaderboardsRouter);
adminRouter.use('/overview', adminOverviewRouter);

const roleSchema = z.object({ role: z.enum(['player', 'admin']) });

/** Superadmin only. A superadmin cannot be changed here and nobody can change their own role. */
adminRouter.post('/users/:id/role', requireRole('superadmin'), validateBody(roleSchema), async (req, res, next) => {
  try {
    const targetId = String(req.params.id);
    const { role } = req.body as z.infer<typeof roleSchema>;
    if (targetId === req.user!.uid) throw badRequest('You cannot change your own role');

    const target = await adminAuth.getUser(targetId).catch(() => null);
    if (!target) throw notFound('User not found');
    if (target.customClaims?.role === 'superadmin') throw badRequest('Superadmin roles are changed with the server script only');

    await adminAuth.setCustomUserClaims(targetId, { role });
    await db.collection('users').doc(targetId).set({ role, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    await adminAuth.revokeRefreshTokens(targetId); // takes effect at their next token refresh
    await audit(req.user!, 'user.role_changed', { type: 'user', id: targetId }, `Role set to ${role}`, { role });
    res.json({ ok: true });
  } catch (e) { next(e); }
});
