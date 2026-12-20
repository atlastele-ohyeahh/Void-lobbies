import rateLimit from 'express-rate-limit';

const body = { error: { code: 'rate_limited', message: 'Too many requests. Wait a moment and try again.' } };
export const generalLimiter = rateLimit({ windowMs: 60_000, limit: 100, standardHeaders: true, legacyHeaders: false, message: body });
export const authLimiter = rateLimit({ windowMs: 60_000, limit: 10, standardHeaders: true, legacyHeaders: false, message: body });

/** Room credential fetches: 20 per minute per signed-in user. Mount after requireAuth. */
export const roomLimiter = rateLimit({
  windowMs: 60_000, limit: 20, standardHeaders: true, legacyHeaders: false, message: body,
  keyGenerator: (req) => (req as { user?: { uid: string } }).user?.uid ?? 'anon',
  validate: { keyGeneratorIpFallback: false },
});
