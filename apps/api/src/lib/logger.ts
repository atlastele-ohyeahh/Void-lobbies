import pino from 'pino';
import { env } from '../config/env.js';

export const logger = pino({
  level: env.NODE_ENV === 'production' ? 'info' : 'debug',
  // Never log credentials or tokens.
  redact: ['req.headers.authorization', 'req.headers.cookie', '*.roomPassword', '*.password'],
});
