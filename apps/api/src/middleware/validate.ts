import type { NextFunction, Request, Response } from 'express';
import type { ZodTypeAny, z } from 'zod';
import { badRequest } from '../lib/errors.js';

export const validateBody = <T extends ZodTypeAny>(schema: T) =>
  (req: Request, _res: Response, next: NextFunction) => {
    const r = schema.safeParse(req.body);
    if (!r.success) return next(badRequest('Invalid input', r.error.flatten().fieldErrors));
    req.body = r.data as z.infer<T>;
    next();
  };
