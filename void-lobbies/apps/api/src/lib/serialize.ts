import { Timestamp } from 'firebase-admin/firestore';

/** Firestore Timestamps become ISO strings so the frontend never sees internal types. */
export function serialize<T>(v: T): T {
  if (v instanceof Timestamp) return v.toDate().toISOString() as unknown as T;
  if (Array.isArray(v)) return v.map(serialize) as unknown as T;
  if (v && typeof v === 'object') {
    return Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, x]) => [k, serialize(x)])) as T;
  }
  return v;
}
