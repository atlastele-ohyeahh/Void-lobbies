import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import pinoHttp from 'pino-http';
import { corsOrigins } from './config/env.js';
import { forbidden } from './lib/errors.js';
import { logger } from './lib/logger.js';
import { generalLimiter } from './middleware/rateLimit.js';
import { errorHandler, notFoundHandler } from './middleware/error.js';
import { authRouter } from './modules/auth/routes.js';
import { adminRouter } from './modules/admin/routes.js';
import { usersRouter } from './modules/users/routes.js';
import { teamsRouter, invitesRouter } from './modules/teams/routes.js';
import { tournamentsRouter } from './modules/tournaments/routes.js';
import { eventMatchesRouter } from './modules/matches/routes.js';
import { publicResultsRouter } from './modules/results/routes.js';
import { leaderboardsRouter, standingsRouter } from './modules/leaderboards/routes.js';
import { announcementsRouter } from './modules/announcements/routes.js';
import { notificationsRouter } from './modules/notifications/routes.js';
import { matchDisputesRouter, adminDisputesRouter } from './modules/disputes/routes.js';
import { certificatesRouter, adminCertificatesRouter } from './modules/certificates/routes.js';
import { dashboardRouter } from './modules/dashboard/routes.js';
import { roomRouter } from './modules/roomCredentials/routes.js';
import { eventRegistrationsRouter, registrationsRouter } from './modules/registrations/routes.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1); // Railway sits behind a proxy; needed for correct rate-limit IPs
  app.use(helmet());
  app.use(compression());
  app.use(pinoHttp({ logger }));
  app.use(cors({
    origin(origin, cb) {
      if (!origin || corsOrigins.includes(origin)) return cb(null, true);
      cb(forbidden('Origin not allowed'));
    },
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'],
    allowedHeaders: ['Authorization', 'Content-Type'],
  }));
  app.use(express.json({ limit: '100kb' }));
  app.use(generalLimiter);

  app.get('/health', (_req, res) => res.json({ ok: true }));
  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/users', usersRouter);
  app.use('/api/v1/teams', teamsRouter);
  app.use('/api/v1/invites', invitesRouter);
  app.use('/api/v1/tournaments', tournamentsRouter);
  app.use('/api/v1/tournaments/:id/registrations', eventRegistrationsRouter);
  app.use('/api/v1/leaderboards', leaderboardsRouter);
  app.use('/api/v1/tournaments/:id/standings', standingsRouter);
  app.use('/api/v1/tournaments/:id/matches', eventMatchesRouter);
  app.use('/api/v1/announcements', announcementsRouter);
  app.use('/api/v1/notifications', notificationsRouter);
  app.use('/api/v1/dashboard', dashboardRouter);
  app.use('/api/v1/certificates', certificatesRouter);
  app.use('/api/v1/admin/certificates', adminCertificatesRouter);
  app.use('/api/v1/admin/disputes', adminDisputesRouter);
  app.use('/api/v1/matches', matchDisputesRouter);
  app.use('/api/v1/matches', roomRouter);
  app.use('/api/v1/matches', publicResultsRouter);
  app.use('/api/v1/registrations', registrationsRouter);
  app.use('/api/v1/admin', adminRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
