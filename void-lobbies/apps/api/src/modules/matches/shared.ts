import { Timestamp } from 'firebase-admin/firestore';
import { serialize } from '../../lib/serialize.js';

/** A match's room is visible to eligible players once published, or once its scheduled publish time has passed. */
export function roomAvailable(m: FirebaseFirestore.DocumentData, now = Date.now()): boolean {
  if (!m.hasRoom) return false;
  if (m.roomPublished) return true;
  const at = m.roomPublishAt as Timestamp | null | undefined;
  return !!at && at.toMillis() <= now;
}

/** Never includes credentials. Credentials only exist in roomCredentials/{matchId}. */
export function publicMatch(id: string, m: FirebaseFirestore.DocumentData) {
  return serialize({
    id, tournamentId: m.tournamentId, matchNumber: m.matchNumber, name: m.name, map: m.map, startsAt: m.startsAt,
    status: m.status, lobby: m.lobby ?? null, resultsStatus: m.resultsStatus ?? 'none', roomAvailable: roomAvailable(m),
  });
}
