import { Router } from 'express';
import { z } from 'zod';
import { FieldValue, type DocumentReference, type Transaction } from 'firebase-admin/firestore';
import { TEAM_MAX_SIZE, teamCreateSchema, teamInviteSchema } from '@void/shared';
import { bucket, db } from '../../lib/firebaseAdmin.js';
import { requireAuth } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { badRequest, conflict, forbidden, notFound } from '../../lib/errors.js';
import { serialize } from '../../lib/serialize.js';
import { notifyUsers } from '../../lib/notify.js';

export const teamsRouter = Router();
export const invitesRouter = Router();
teamsRouter.use(requireAuth);
invitesRouter.use(requireAuth);

const nameKey = (name: string) => encodeURIComponent(name.toLowerCase());
const INVITE_TTL_MS = 7 * 24 * 3600 * 1000;

function assertUnlocked(team: FirebaseFirestore.DocumentData) {
  if ((team.lockedRegistrations ?? 0) > 0) {
    throw conflict('The roster is locked while the team is registered for an event. Cancel the registration first.');
  }
}
async function getTeamTx(tx: Transaction, ref: DocumentReference) {
  const snap = await tx.get(ref);
  if (!snap.exists) throw notFound('Team not found');
  return snap.data()!;
}

teamsRouter.post('/', validateBody(teamCreateSchema), async (req, res, next) => {
  try {
    const uid = req.user!.uid;
    const { name } = req.body as z.infer<typeof teamCreateSchema>;
    const userRef = db.doc(`users/${uid}`);
    const lockRef = db.doc(`teamNames/${nameKey(name)}`);
    const teamRef = db.collection('teams').doc();
    await db.runTransaction(async (tx) => {
      const [user, lock] = await Promise.all([tx.get(userRef), tx.get(lockRef)]);
      if (!user.exists) throw notFound('Profile not set up');
      if (user.data()!.teamId) throw conflict('You are already in a team. Leave it first.');
      if (lock.exists) throw conflict('That team name is taken');
      const now = FieldValue.serverTimestamp();
      tx.set(lockRef, { teamId: teamRef.id });
      tx.set(teamRef, {
        name, nameLower: name.toLowerCase(), logoURL: null, captainId: uid, memberIds: [uid], memberCount: 1,
        lockedRegistrations: 0, createdAt: now, stats: { matches: 0, kills: 0, points: 0, wins: 0, mvps: 0, placementSum: 0 },
      });
      tx.set(userRef, { teamId: teamRef.id, updatedAt: now }, { merge: true });
    });
    res.status(201).json({ id: teamRef.id });
  } catch (e) { next(e); }
});

teamsRouter.get('/:id', async (req, res, next) => {
  try {
    const snap = await db.doc(`teams/${String(req.params.id)}`).get();
    if (!snap.exists) throw notFound('Team not found');
    const t = snap.data()!;
    const profiles = await db.getAll(...(t.memberIds as string[]).map((id) => db.doc(`users/${id}/public/profile`)));
    const members = profiles.map((p) => ({ uid: p.ref.parent.parent!.id, displayName: p.data()?.displayName ?? 'Player', photoURL: p.data()?.photoURL ?? null }));
    res.json(serialize({
      id: snap.id, name: t.name, logoURL: t.logoURL, captainId: t.captainId, memberCount: t.memberCount,
      locked: (t.lockedRegistrations ?? 0) > 0, members,
    }));
  } catch (e) { next(e); }
});

teamsRouter.patch('/:id', validateBody(z.object({ name: teamCreateSchema.shape.name })), async (req, res, next) => {
  try {
    const teamRef = db.doc(`teams/${String(req.params.id)}`);
    const { name } = req.body as { name: string };
    await db.runTransaction(async (tx) => {
      const t = await getTeamTx(tx, teamRef);
      if (t.captainId !== req.user!.uid) throw forbidden('Only the captain can rename the team');
      if (t.nameLower === name.toLowerCase()) { tx.update(teamRef, { name }); return; }
      const newLock = db.doc(`teamNames/${nameKey(name)}`);
      if ((await tx.get(newLock)).exists) throw conflict('That team name is taken');
      tx.delete(db.doc(`teamNames/${nameKey(t.name)}`));
      tx.set(newLock, { teamId: teamRef.id });
      tx.update(teamRef, { name, nameLower: name.toLowerCase() });
    });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

teamsRouter.put('/:id/logo', validateBody(z.object({ path: z.string().max(200) })), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const { path } = req.body as { path: string };
    const snap = await db.doc(`teams/${id}`).get();
    if (!snap.exists) throw notFound('Team not found');
    if (snap.data()!.captainId !== req.user!.uid) throw forbidden('Only the captain can change the logo');
    if (!new RegExp(`^teams/${id}/[\\w.\\-]+$`).test(path)) throw badRequest('Invalid logo path');
    const [exists] = await bucket.file(path).exists();
    if (!exists) throw badRequest('Upload not found. Try uploading again.');
    const url = `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(path)}?alt=media`;
    await snap.ref.update({ logoURL: url });
    res.json({ logoURL: url });
  } catch (e) { next(e); }
});

// ---- invites ----
teamsRouter.post('/:id/invites', validateBody(teamInviteSchema), async (req, res, next) => {
  try {
    const teamId = String(req.params.id);
    const { ffUid } = req.body as z.infer<typeof teamInviteSchema>;
    const teamRef = db.doc(`teams/${teamId}`);
    const lock = await db.doc(`uidLocks/${ffUid}`).get();
    if (!lock.exists) throw notFound('No player has that Free Fire UID');
    const targetId = lock.data()!.userId as string;

    await db.runTransaction(async (tx) => {
      const t = await getTeamTx(tx, teamRef);
      if (t.captainId !== req.user!.uid) throw forbidden('Only the captain can invite players');
      assertUnlocked(t);
      if (t.memberCount >= TEAM_MAX_SIZE) throw conflict(`A team can have at most ${TEAM_MAX_SIZE} players`);
      if (targetId === req.user!.uid) throw badRequest('You are already on this team');
      const target = await tx.get(db.doc(`users/${targetId}`));
      if (!target.exists || target.data()!.banned) throw notFound('No player has that Free Fire UID');
      if (target.data()!.teamId) throw conflict('That player is already in a team');
      const inviteRef = db.doc(`teamInvites/${teamId}_${targetId}`);
      const existing = await tx.get(inviteRef);
      if (existing.exists && existing.data()!.status === 'pending' && existing.data()!.expiresAt.toMillis() > Date.now()) {
        throw conflict('That player already has a pending invite');
      }
      tx.set(inviteRef, {
        teamId, teamName: t.name, toUserId: targetId, toName: target.data()!.displayName, toFfUid: ffUid,
        createdBy: req.user!.uid, status: 'pending', createdAt: FieldValue.serverTimestamp(),
        expiresAt: new Date(Date.now() + INVITE_TTL_MS),
      });
    });
    await notifyUsers([targetId], { type: 'invite', title: 'Team invite', body: 'You were invited to join a team', link: '/teams' });
    res.status(201).json({ ok: true });
  } catch (e) { next(e); }
});

teamsRouter.get('/:id/invites', async (req, res, next) => {
  try {
    const teamId = String(req.params.id);
    const team = await db.doc(`teams/${teamId}`).get();
    if (!team.exists) throw notFound('Team not found');
    if (team.data()!.captainId !== req.user!.uid) throw forbidden();
    const q = await db.collection('teamInvites').where('teamId', '==', teamId).where('status', '==', 'pending').get();
    res.json(serialize(q.docs.map((d) => ({ id: d.id, toName: d.data().toName, expiresAt: d.data().expiresAt }))));
  } catch (e) { next(e); }
});

invitesRouter.get('/mine', async (req, res, next) => {
  try {
    const q = await db.collection('teamInvites').where('toUserId', '==', req.user!.uid).where('status', '==', 'pending').get();
    const now = Date.now();
    res.json(serialize(q.docs.filter((d) => d.data().expiresAt.toMillis() > now)
      .map((d) => ({ id: d.id, teamId: d.data().teamId, teamName: d.data().teamName, expiresAt: d.data().expiresAt }))));
  } catch (e) { next(e); }
});

invitesRouter.post('/:id/accept', async (req, res, next) => {
  try {
    const uid = req.user!.uid;
    const invRef = db.doc(`teamInvites/${String(req.params.id)}`);
    await db.runTransaction(async (tx) => {
      const inv = await tx.get(invRef);
      if (!inv.exists || inv.data()!.toUserId !== uid) throw notFound('Invite not found');
      const d = inv.data()!;
      if (d.status !== 'pending') throw conflict('This invite was already answered');
      if (d.expiresAt.toMillis() < Date.now()) throw conflict('This invite has expired');
      const userRef = db.doc(`users/${uid}`);
      const teamRef = db.doc(`teams/${d.teamId}`);
      const [user, team] = await Promise.all([tx.get(userRef), tx.get(teamRef)]);
      if (user.data()?.teamId) throw conflict('You are already in a team. Leave it first.');
      if (!team.exists) throw notFound('That team no longer exists');
      const t = team.data()!;
      assertUnlocked(t);
      if (t.memberCount >= TEAM_MAX_SIZE) throw conflict('That team is full');
      tx.update(teamRef, { memberIds: FieldValue.arrayUnion(uid), memberCount: FieldValue.increment(1) });
      tx.set(userRef, { teamId: d.teamId, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
      tx.update(invRef, { status: 'accepted' });
    });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

invitesRouter.post('/:id/decline', async (req, res, next) => {
  try {
    const ref = db.doc(`teamInvites/${String(req.params.id)}`);
    const snap = await ref.get();
    if (!snap.exists || snap.data()!.toUserId !== req.user!.uid) throw notFound('Invite not found');
    await ref.update({ status: 'declined' });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

// ---- members ----
/** Captain removes a member, or a non-captain member leaves (uid === self). */
teamsRouter.delete('/:id/members/:uid', async (req, res, next) => {
  try {
    const teamRef = db.doc(`teams/${String(req.params.id)}`);
    const targetId = String(req.params.uid);
    const me = req.user!.uid;
    await db.runTransaction(async (tx) => {
      const t = await getTeamTx(tx, teamRef);
      assertUnlocked(t);
      const isCaptain = t.captainId === me;
      if (targetId === t.captainId) throw badRequest('The captain cannot be removed. Transfer captaincy or disband the team.');
      if (!isCaptain && targetId !== me) throw forbidden('Only the captain can remove other players');
      if (!(t.memberIds as string[]).includes(targetId)) throw notFound('That player is not in the team');
      tx.update(teamRef, { memberIds: FieldValue.arrayRemove(targetId), memberCount: FieldValue.increment(-1) });
      tx.set(db.doc(`users/${targetId}`), { teamId: null, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

teamsRouter.post('/:id/captain', validateBody(z.object({ userId: z.string().min(1) })), async (req, res, next) => {
  try {
    const teamRef = db.doc(`teams/${String(req.params.id)}`);
    const { userId } = req.body as { userId: string };
    await db.runTransaction(async (tx) => {
      const t = await getTeamTx(tx, teamRef);
      if (t.captainId !== req.user!.uid) throw forbidden('Only the captain can assign a new captain');
      if (!(t.memberIds as string[]).includes(userId)) throw badRequest('The new captain must be a team member');
      tx.update(teamRef, { captainId: userId });
    });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

/** Disband: captain only, and only when they are the last member. */
teamsRouter.delete('/:id', async (req, res, next) => {
  try {
    const teamRef = db.doc(`teams/${String(req.params.id)}`);
    await db.runTransaction(async (tx) => {
      const t = await getTeamTx(tx, teamRef);
      if (t.captainId !== req.user!.uid) throw forbidden('Only the captain can disband the team');
      assertUnlocked(t);
      if (t.memberCount > 1) throw conflict('Remove the other players first');
      tx.delete(teamRef);
      tx.delete(db.doc(`teamNames/${nameKey(t.name)}`));
      tx.set(db.doc(`users/${req.user!.uid}`), { teamId: null, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    });
    res.json({ ok: true });
  } catch (e) { next(e); }
});
