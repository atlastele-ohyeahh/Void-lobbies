import { FieldValue } from 'firebase-admin/firestore';
import { db } from './firebaseAdmin.js';
import type { AuthUser } from '../middleware/auth.js';

export async function audit(
  actor: AuthUser,
  action: string,
  target: { type: string; id: string },
  summary: string,
  metadata: Record<string, unknown> = {},
) {
  await db.collection('adminLogs').add({
    actorId: actor.uid,
    actorName: actor.name ?? actor.email ?? actor.uid,
    action,
    targetType: target.type,
    targetId: target.id,
    summary,
    metadata,
    at: FieldValue.serverTimestamp(),
  });
}
