import { Router } from 'express';
import { z } from 'zod';
import { FieldValue, type Query } from 'firebase-admin/firestore';
import { REGISTRATION_STATUSES } from '@void/shared';
import { db } from '../../lib/firebaseAdmin.js';
import { validateBody } from '../../middleware/validate.js';
import { audit } from '../../lib/audit.js';
import { badRequest, conflict, notFound } from '../../lib/errors.js';
import { serialize } from '../../lib/serialize.js';
import { notifyUsers } from '../../lib/notify.js';

export const adminRegistrationsRouter = Router();
const PAGE = 25;

const listSchema = z.object({
  tournamentId: z.string().optional(),
  status: z.enum(REGISTRATION_STATUSES).optional(),
  cursor: z.string().optional(), // createdAt ms
});

function row(id: string, r: FirebaseFirestore.DocumentData) {
  return serialize({
    id, tournamentId: r.tournamentId, tournamentName: r.tournamentName, mode: r.mode, teamId: r.teamId, teamName: r.teamName,
    captainId: r.captainId, participants: r.participants, status: r.status, note: r.note ?? null, slotNumber: r.slotNumber ?? null,
    createdAt: r.createdAt,
  });
}

adminRegistrationsRouter.get('/', async (req, res, next) => {
  try {
    const p = listSchema.safeParse(req.query);
    if (!p.success) throw badRequest('Invalid filters');
    const { tournamentId, status, cursor } = p.data;
    let q: Query = db.collection('registrations');
    if (tournamentId) q = q.where('tournamentId', '==', tournamentId);
    if (status) q = q.where('status', '==', status);
    q = q.orderBy('createdAt', 'desc');
    if (cursor) q = q.startAfter(new Date(Number(cursor)));
    const snap = await q.limit(PAGE + 1).get();
    const docs = snap.docs.slice(0, PAGE);
    const last = docs[docs.length - 1];
    res.json({
      items: docs.map((d) => row(d.id, d.data())),
      nextCursor: snap.docs.length > PAGE && last ? String(last.data().createdAt.toMillis()) : null,
    });
  } catch (e) { next(e); }
});

/** CSV export of one event's registrations. Cells starting with = + - @ are prefixed to stop spreadsheet formula injection. */
adminRegistrationsRouter.get('/export.csv', async (req, res, next) => {
  try {
    const tournamentId = String(req.query.tournamentId ?? '');
    if (!tournamentId) throw badRequest('tournamentId is required');
    const snap = await db.collection('registrations').where('tournamentId', '==', tournamentId).orderBy('createdAt').limit(1000).get();
    const cell = (v: unknown) => {
      let s = String(v ?? '');
      if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
      return `"${s.replace(/"/g, '""')}"`;
    };
    const lines = ['Status,Slot,Team,Captain,Players (name / Free Fire UID),Registered'];
    snap.docs.forEach((d) => {
      const r = d.data();
      const captain = (r.participants as { uid: string; name: string }[]).find((p) => p.uid === r.captainId)?.name;
      const players = (r.participants as { name: string; ffUid: string }[]).map((p) => `${p.name} / ${p.ffUid}`).join('; ');
      lines.push([r.status, r.slotNumber ?? '', r.teamName ?? '', captain, players, r.createdAt.toDate().toISOString()].map(cell).join(','));
    });
    await audit(req.user!, 'registrations.exported', { type: 'tournament', id: tournamentId }, `Exported ${snap.size} registrations`);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="registrations-${tournamentId}.csv"`);
    res.send('\ufeff' + lines.join('\r\n'));
  } catch (e) { next(e); }
});

const decisionSchema = z.object({ note: z.string().trim().max(300).optional() });

/**
 * Moves a registration to a new status inside one transaction and keeps counts, locks and slots consistent.
 *  approve: pending -> approved (count approved)
 *  reject / cancel: frees locks, capacity, team roster lock, and any assigned slot.
 */
async function transition(id: string, to: 'approved' | 'rejected' | 'cancelled', note: string | undefined, actor: { uid: string }) {
  const ref = db.doc(`registrations/${id}`);
  let summary = '';
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw notFound('Registration not found');
    const r = snap.data()!;
    const from = r.status as string;
    const ok = to === 'approved' ? from === 'pending' : to === 'rejected' ? from === 'pending' : ['pending', 'approved'].includes(from);
    if (!ok) throw conflict(`A ${from} registration cannot be ${to}`);
    const tRef = db.doc(`tournaments/${r.tournamentId}`);
    const tSnap = await tx.get(tRef);
    const slotRef = r.slotNumber ? db.doc(`tournaments/${r.tournamentId}/slots/${r.slotNumber}`) : null;

    tx.update(ref, { status: to, note: note ?? null, reviewedBy: actor.uid, reviewedAt: FieldValue.serverTimestamp(), ...(to !== 'approved' ? { slotNumber: null } : {}) });
    if (to === 'approved') {
      if (tSnap.exists) tx.update(tRef, { approvedCount: FieldValue.increment(1) });
    } else {
      (r.participantIds as string[]).forEach((u) => tx.delete(db.doc(`tournaments/${r.tournamentId}/regLocks/${u}`)));
      if (tSnap.exists) tx.update(tRef, { registeredCount: FieldValue.increment(-1), ...(from === 'approved' ? { approvedCount: FieldValue.increment(-1) } : {}) });
      if (r.teamId) tx.update(db.doc(`teams/${r.teamId}`), { lockedRegistrations: FieldValue.increment(-1) });
      if (slotRef) tx.set(slotRef, { registrationId: null, teamName: null, captainName: null, players: [], status: 'available' }, { merge: true });
    }
    summary = `${r.teamName ?? r.participants[0]?.name}: ${from} -> ${to}`;
  });
  return summary;
}

for (const [path, to] of [['approve', 'approved'], ['reject', 'rejected'], ['cancel', 'cancelled']] as const) {
  adminRegistrationsRouter.post(`/:id/${path}`, validateBody(decisionSchema), async (req, res, next) => {
    try {
      const id = String(req.params.id);
      const summary = await transition(id, to, (req.body as z.infer<typeof decisionSchema>).note, req.user!);
      await audit(req.user!, `registration.${to}`, { type: 'registration', id }, summary);
      const r = (await db.doc(`registrations/${id}`).get()).data();
      if (r && to !== 'cancelled') await notifyUsers(r.participantIds as string[], { type: 'registration', title: `Registration ${to}`, body: `${r.tournamentName}${(req.body as { note?: string }).note ? `: ${(req.body as { note?: string }).note}` : ''}`, link: `/${r.kind === 'scrim' ? 'scrims' : 'tournaments'}/${r.tournamentId}` });
      res.json({ ok: true });
    } catch (e) { next(e); }
  });
}
