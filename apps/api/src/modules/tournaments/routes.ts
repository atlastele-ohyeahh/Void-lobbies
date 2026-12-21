import { Router } from 'express';
import { z } from 'zod';
import { Timestamp, type Query } from 'firebase-admin/firestore';
import { EVENT_KINDS, EVENT_STATUSES, GAME_MODES } from '@void/shared';
import { db } from '../../lib/firebaseAdmin.js';
import { optionalAuth, requireAuth } from '../../middleware/auth.js';
import { badRequest, notFound } from '../../lib/errors.js';
import { serialize } from '../../lib/serialize.js';

export const tournamentsRouter = Router();

const PUBLIC_STATUSES = ['registration_open', 'registration_closed', 'live', 'completed'];
const PAGE = 20;

const listQuery = z.object({
  kind: z.enum(EVENT_KINDS),
  status: z.enum(EVENT_STATUSES).optional(),
  mode: z.enum(GAME_MODES).optional(),
  q: z.string().trim().toLowerCase().max(40).optional(),
  cursor: z.string().optional(), // startsAt ms (or nameLower when searching)
  sort: z.enum(['asc', 'desc']).default('asc'),
});

export function publicTournament(id: string, d: FirebaseFirestore.DocumentData) {
  return serialize({
    id, kind: d.kind, name: d.name, description: d.description, mode: d.mode, status: d.status,
    bannerURL: d.bannerURL ?? null, registrationOpensAt: d.registrationOpensAt, registrationClosesAt: d.registrationClosesAt,
    startsAt: d.startsAt, maxParticipants: d.maxParticipants, registeredCount: d.registeredCount ?? 0,
    approvedCount: d.approvedCount ?? 0, matchCount: d.matchCount, maps: d.maps, winners: d.winners ?? null,
  });
}

/**
 * Public list. Players never see drafts or archived events.
 * Without a search term: ordered by start time (composite indexes in firestore.indexes.json).
 * With a search term: prefix match on nameLower, other filters applied after the query.
 */
tournamentsRouter.get('/', optionalAuth, async (req, res, next) => {
  try {
    const p = listQuery.safeParse(req.query);
    if (!p.success) throw badRequest('Invalid filters', p.error.flatten().fieldErrors);
    const { kind, status, mode, q, cursor, sort } = p.data;
    const isAdmin = req.user?.role === 'admin' || req.user?.role === 'superadmin';
    if (status && (status === 'draft' || status === 'archived') && !isAdmin) throw badRequest('Invalid status');

    let query: Query = db.collection('tournaments').where('kind', '==', kind);
    if (q) {
      query = query.where('nameLower', '>=', q).where('nameLower', '<=', q + '\uf8ff').orderBy('nameLower');
      if (cursor) query = query.startAfter(cursor);
    } else {
      query = status ? query.where('status', '==', status) : query.where('status', 'in', isAdmin ? [...PUBLIC_STATUSES, 'draft'] : PUBLIC_STATUSES);
      if (mode) query = query.where('mode', '==', mode);
      query = query.orderBy('startsAt', sort);
      if (cursor) query = query.startAfter(Timestamp.fromMillis(Number(cursor)));
    }
    const snap = await query.limit(PAGE + 1).get();
    let docs = snap.docs;
    const hasMore = docs.length > PAGE;
    docs = docs.slice(0, PAGE);

    type TournamentListItem = FirebaseFirestore.DocumentData & {
  id: string;
  status: string;
  mode?: string;
};

let items: TournamentListItem[] = docs.map((d) => ({
  id: d.id,
  ...d.data(),
}));
    if (q) {
      items = items.filter((d) =>
        (status ? d.status === status : isAdmin ? true : PUBLIC_STATUSES.includes(d.status)) && (!mode || d.mode === mode));
    }
    const last = docs[docs.length - 1];
    const nextCursor = hasMore && last ? (q ? String(last.data().nameLower) : String((last.data().startsAt as Timestamp).toMillis())) : null;
    res.json({ items: items.map((d) => publicTournament(d.id, d)), nextCursor });
  } catch (e) { next(e); }
});

tournamentsRouter.get('/:id', optionalAuth, async (req, res, next) => {
  try {
    const snap = await db.doc(`tournaments/${String(req.params.id)}`).get();
    const isAdmin = req.user?.role === 'admin' || req.user?.role === 'superadmin';
    if (!snap.exists || (!isAdmin && !PUBLIC_STATUSES.includes(snap.data()!.status))) throw notFound('Event not found');
    res.json(publicTournament(snap.id, snap.data()!));
  } catch (e) { next(e); }
});

/** Approved participants only, names and team info (no Free Fire UIDs or emails). Signed-in users only. */
tournamentsRouter.get('/:id/participants', requireAuth, async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const t = await db.doc(`tournaments/${id}`).get();
    if (!t.exists || !PUBLIC_STATUSES.includes(t.data()!.status)) throw notFound('Event not found');
    const q = await db.collection('registrations').where('tournamentId', '==', id).where('status', '==', 'approved').limit(250).get();
    res.json(q.docs.map((d) => {
      const r = d.data();
      return { id: d.id, teamName: r.teamName ?? r.participants[0]?.name, players: (r.participants as { name: string }[]).map((p) => p.name) };
    }));
  } catch (e) { next(e); }
});

/** Slot list for signed-in users. Returns names only; `mine` tells the client which slot is theirs. */
tournamentsRouter.get('/:id/slots', requireAuth, async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const t = await db.doc(`tournaments/${id}`).get();
    if (!t.exists || !PUBLIC_STATUSES.includes(t.data()!.status)) throw notFound('Event not found');
    const snap = await db.collection(`tournaments/${id}/slots`).orderBy('slotNumber').get();
    let mine: number | null = null;
    const slots = snap.docs.map((d) => {
      const s = d.data();
      const players = (s.players ?? []) as { uid: string; name: string }[];
      if (players.some((p) => p.uid === req.user!.uid)) mine = s.slotNumber;
      return { slotNumber: s.slotNumber, status: s.status, teamName: s.teamName, captainName: s.captainName, players: players.map((p) => p.name) };
    });
    res.json({ slots, mine, total: t.data()!.maxParticipants });
  } catch (e) { next(e); }
});
