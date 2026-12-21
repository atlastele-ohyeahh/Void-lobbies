import { Router } from 'express';
import { z } from 'zod';
import { FieldValue } from 'firebase-admin/firestore';
import { db } from '../../lib/firebaseAdmin.js';
import { validateBody } from '../../middleware/validate.js';
import { audit } from '../../lib/audit.js';
import { badRequest, conflict, notFound } from '../../lib/errors.js';
import { notifyUsers } from '../../lib/notify.js';

/**
 * Slots live at tournaments/{id}/slots/{slotNumber}. The document ID is the slot number, so two teams
 * can never hold the same slot. A registration holds at most one slot (registration.slotNumber).
 * Slot docs for 1..maxParticipants are created lazily on first admin action.
 */
export const adminSlotsRouter = Router({ mergeParams: true });
const tid = (req: { params: Record<string, string> }) => String(req.params.id);

async function ensureSlots(tournamentId: string, max: number) {
  const col = db.collection(`tournaments/${tournamentId}/slots`);
  const existing = await col.select().get();
  if (existing.size >= max) return;
  const have = new Set(existing.docs.map((d) => d.id));
  const batch = db.batch();
  for (let n = 1; n <= max; n++) {
    if (!have.has(String(n))) batch.set(col.doc(String(n)), { slotNumber: n, registrationId: null, teamName: null, captainName: null, players: [], status: 'available' });
  }
  await batch.commit();
}

function slotFields(r: FirebaseFirestore.DocumentData) {
  const participants = r.participants as { uid: string; name: string }[];
  return {
    registrationId: r.id as string, teamName: r.teamName ?? participants[0]?.name ?? 'Player',
    captainName: participants.find((p) => p.uid === r.captainId)?.name ?? participants[0]?.name ?? '',
    players: participants.map((p) => ({ uid: p.uid, name: p.name })), status: 'occupied',
  };
}

adminSlotsRouter.get('/', async (req, res, next) => {
  try {
    const t = await db.doc(`tournaments/${tid(req as never)}`).get();
    if (!t.exists) throw notFound('Event not found');
    await ensureSlots(t.id, t.data()!.maxParticipants);
    const snap = await db.collection(`tournaments/${t.id}/slots`).orderBy('slotNumber').get();
    res.json(snap.docs.map((d) => d.data()));
  } catch (e) { next(e); }
});

const assignSchema = z.object({ registrationId: z.string().min(1) });

/** Assign or move a registration to a slot. If the registration already holds another slot, that one is freed. */
adminSlotsRouter.put('/:n', validateBody(assignSchema), async (req, res, next) => {
  try {
    const tournamentId = tid(req as never);
    const n = Number(req.params.n);
    const { registrationId } = req.body as z.infer<typeof assignSchema>;
    const tRef = db.doc(`tournaments/${tournamentId}`);
    const t = await tRef.get();
    if (!t.exists) throw notFound('Event not found');
    if (!Number.isInteger(n) || n < 1 || n > t.data()!.maxParticipants) throw badRequest('Slot number is out of range');
    await ensureSlots(tournamentId, t.data()!.maxParticipants);

    await db.runTransaction(async (tx) => {
      const slotRef = db.doc(`tournaments/${tournamentId}/slots/${n}`);
      const regRef = db.doc(`registrations/${registrationId}`);
      const [slot, reg] = await Promise.all([tx.get(slotRef), tx.get(regRef)]);
      if (!reg.exists || reg.data()!.tournamentId !== tournamentId) throw notFound('Registration not found for this event');
      const r: FirebaseFirestore.DocumentData & {
  id: string;
  status: string;
  slotNumber?: number | null;
} = {
  id: reg.id,
  ...reg.data()!,
};
      if (r.status !== 'approved') throw conflict('Only approved registrations can receive a slot');
      if (slot.data()?.status === 'occupied' && slot.data()?.registrationId !== registrationId) throw conflict(`Slot ${n} is already taken`);
      const oldN = r.slotNumber as number | null | undefined;
      if (oldN && oldN !== n) {
        tx.set(db.doc(`tournaments/${tournamentId}/slots/${oldN}`), { registrationId: null, teamName: null, captainName: null, players: [], status: 'available' }, { merge: true });
      }
      tx.set(slotRef, { slotNumber: n, ...slotFields(r) });
      tx.update(regRef, { slotNumber: n });
    });
    await audit(req.user!, 'slot.assigned', { type: 'tournament', id: tournamentId }, `Slot ${n} assigned`, { registrationId, slot: n });
    const reg = (await db.doc(`registrations/${registrationId}`).get()).data();
    if (reg) await notifyUsers(reg.participantIds as string[], { type: 'slot', title: `You have slot ${n}`, body: String(t.data()!.name), link: `/${t.data()!.kind === 'scrim' ? 'scrims' : 'tournaments'}/${tournamentId}/slots` });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

adminSlotsRouter.delete('/:n', async (req, res, next) => {
  try {
    const tournamentId = tid(req as never);
    const n = Number(req.params.n);
    await db.runTransaction(async (tx) => {
      const slotRef = db.doc(`tournaments/${tournamentId}/slots/${n}`);
      const slot = await tx.get(slotRef);
      if (!slot.exists || slot.data()!.status !== 'occupied') throw notFound('That slot is already empty');
      tx.update(db.doc(`registrations/${slot.data()!.registrationId}`), { slotNumber: null });
      tx.set(slotRef, { registrationId: null, teamName: null, captainName: null, players: [], status: 'available' }, { merge: true });
    });
    await audit(req.user!, 'slot.removed', { type: 'tournament', id: tournamentId }, `Slot ${n} cleared`);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

const autoSchema = z.object({ mode: z.enum(['sequential', 'random']).default('sequential') });

/** Fills free slots with approved, unassigned registrations. Existing assignments are never moved. */
adminSlotsRouter.post('/auto', validateBody(autoSchema), async (req, res, next) => {
  try {
    const tournamentId = tid(req as never);
    const { mode } = req.body as z.infer<typeof autoSchema>;
    const t = await db.doc(`tournaments/${tournamentId}`).get();
    if (!t.exists) throw notFound('Event not found');
    await ensureSlots(tournamentId, t.data()!.maxParticipants);

    const [regs, slots] = await Promise.all([
      db.collection('registrations').where('tournamentId', '==', tournamentId).where('status', '==', 'approved').get(),
      db.collection(`tournaments/${tournamentId}/slots`).orderBy('slotNumber').get(),
    ]);
    const unassigned = regs.docs.filter((d) => !d.data().slotNumber);
    if (mode === 'random') for (let i = unassigned.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [unassigned[i], unassigned[j]] = [unassigned[j]!, unassigned[i]!]; }
    else unassigned.sort((a, b) => a.data().createdAt.toMillis() - b.data().createdAt.toMillis());
    const free = slots.docs.filter((s) => s.data().status !== 'occupied').map((s) => s.data().slotNumber as number);

    const pairs = unassigned.slice(0, free.length).map((d, i) => ({ d, n: free[i]! }));
    // Firestore batches allow 500 writes; each pair writes 2 docs.
    for (let i = 0; i < pairs.length; i += 200) {
      const batch = db.batch();
      pairs.slice(i, i + 200).forEach(({ d, n }) => {
        batch.set(db.doc(`tournaments/${tournamentId}/slots/${n}`), { slotNumber: n, ...slotFields({ id: d.id, ...d.data() }) });
        batch.update(d.ref, { slotNumber: n, updatedAt: FieldValue.serverTimestamp() });
      });
      await batch.commit();
    }
    await audit(req.user!, 'slot.auto_allocated', { type: 'tournament', id: tournamentId }, `Auto-allocated ${pairs.length} slots (${mode})`);
    res.json({ assigned: pairs.length, leftOver: unassigned.length - pairs.length });
  } catch (e) { next(e); }
});
