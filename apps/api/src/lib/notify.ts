import { FieldValue } from 'firebase-admin/firestore';
import { db } from './firebaseAdmin.js';
import { logger } from './logger.js';

export interface Notice { type: string; title: string; body: string; link: string }

/** Best effort: a failed notification must never fail the action that caused it. */
export async function notifyUsers(uids: string[], n: Notice) {
  try {
    const unique = [...new Set(uids)];
    for (let i = 0; i < unique.length; i += 200) {
      const batch = db.batch();
      unique.slice(i, i + 200).forEach((uid) => batch.set(db.collection(`notifications/${uid}/items`).doc(), { ...n, readAt: null, createdAt: FieldValue.serverTimestamp() }));
      await batch.commit();
    }
  } catch (e) { logger.warn({ err: e }, 'notification failed'); }
}
