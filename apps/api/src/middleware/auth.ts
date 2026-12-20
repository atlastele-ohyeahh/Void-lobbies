import type { NextFunction, Request, Response } from 'express';
import type { Role } from '@void/shared';
import { adminAuth } from '../lib/firebaseAdmin.js';
import { forbidden, unauthorized } from '../lib/errors.js';

export interface AuthUser { uid: string; email?: string; name?: string; role: Role }

declare module 'express-serve-static-core' {
  interface Request { user?: AuthUser }
}

/** Role comes ONLY from the verified token's custom claim, never from request bodies or Firestore docs. */
export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) throw unauthorized();
    const decoded = await adminAuth.verifyIdToken(header.slice(7), true);
    const claim = decoded.role;
    const role: Role = claim === 'admin' || claim === 'superadmin' ? claim : 'player';
    req.user = { uid: decoded.uid, email: decoded.email, name: decoded.name, role };
    next();
  } catch (e) {
    next(e instanceof Error && 'status' in e ? e : unauthorized('Invalid or expired session'));
  }
}

export function requireRole(...allowed: Role[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) return next(unauthorized());
    if (!allowed.includes(req.user.role)) return next(forbidden());
    next();
  };
}

/** For public endpoints that behave differently for signed-in users (for example admins seeing drafts). */
export async function optionalAuth(req: Request, res: Response, next: NextFunction) {
  if (!req.headers.authorization) return next();
  return requireAuth(req, res, next);
}
