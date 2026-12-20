import { env } from './config/env.js';
import { createApp } from './app.js';
import { logger } from './lib/logger.js';

const server = createApp().listen(env.PORT, () => logger.info(`VOID LOBBIES API listening on ${env.PORT}`));

// Railway sends SIGTERM on deploy: stop accepting requests and let in-flight ones finish.
for (const sig of ['SIGTERM', 'SIGINT'] as const) {
  process.on(sig, () => { logger.info(`${sig} received, shutting down`); server.close(() => process.exit(0)); setTimeout(() => process.exit(1), 10_000).unref(); });
}
process.on('unhandledRejection', (err) => logger.error({ err }, 'unhandled rejection'));
