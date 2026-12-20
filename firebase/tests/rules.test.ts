import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'void-lobbies-test',
    firestore: { rules: readFileSync('firebase/firestore.rules', 'utf8'), host: '127.0.0.1', port: 8081 },
  });
});
afterAll(async () => { await env.cleanup(); });
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'roomCredentials/m1'), { roomId: '123', roomPassword: 'secret' });
    await setDoc(doc(db, 'matchResults/pub'), { status: 'published' });
    await setDoc(doc(db, 'matchResults/draft'), { status: 'draft' });
    await setDoc(doc(db, 'announcements/live'), { status: 'published', title: 'x' });
    await setDoc(doc(db, 'announcements/hidden'), { status: 'draft', title: 'x' });
    await setDoc(doc(db, 'registrations/r1'), { participantIds: ['alice'], tournamentId: 't1' });
    await setDoc(doc(db, 'users/alice'), { role: 'player', displayName: 'Alice' });
    await setDoc(doc(db, 'notifications/alice/items/n1'), { title: 'hi', readAt: null });
    await setDoc(doc(db, 'adminLogs/l1'), { action: 'x' });
  });
});

const player = (uid = 'alice') => env.authenticatedContext(uid, { role: 'player' }).firestore();
const admin = () => env.authenticatedContext('boss', { role: 'admin' }).firestore();
const anon = () => env.unauthenticatedContext().firestore();

describe('room credentials', () => {
  it('are unreadable by anonymous, player and admin clients', async () => {
    await assertFails(getDoc(doc(anon(), 'roomCredentials/m1')));
    await assertFails(getDoc(doc(player(), 'roomCredentials/m1')));
    await assertFails(getDoc(doc(admin(), 'roomCredentials/m1')));
  });
  it('are not writable by anyone on the client', async () => {
    await assertFails(setDoc(doc(admin(), 'roomCredentials/m2'), { roomId: '1' }));
  });
});

describe('roles and profiles', () => {
  it('player cannot promote themselves', async () => {
    await assertFails(updateDoc(doc(player(), 'users/alice'), { role: 'admin' }));
    await assertFails(setDoc(doc(player(), 'users/alice'), { role: 'admin' }));
  });
  it('player can read their own user doc but not another', async () => {
    await assertSucceeds(getDoc(doc(player(), 'users/alice')));
    await assertFails(getDoc(doc(player('bob'), 'users/alice')));
  });
});

describe('results', () => {
  it('only published results are readable, and only when signed in', async () => {
    await assertSucceeds(getDoc(doc(player(), 'matchResults/pub')));
    await assertFails(getDoc(doc(player(), 'matchResults/draft')));
    await assertFails(getDoc(doc(anon(), 'matchResults/pub')));
  });
  it('clients cannot write results', async () => {
    await assertFails(setDoc(doc(admin(), 'matchResults/pub'), { status: 'published' }));
  });
});

describe('announcements', () => {
  it('players see published only; admins see drafts', async () => {
    await assertSucceeds(getDoc(doc(player(), 'announcements/live')));
    await assertFails(getDoc(doc(player(), 'announcements/hidden')));
    await assertSucceeds(getDoc(doc(admin(), 'announcements/hidden')));
  });
});

describe('registrations and logs', () => {
  it('visible to participants and admins only', async () => {
    await assertSucceeds(getDoc(doc(player('alice'), 'registrations/r1')));
    await assertFails(getDoc(doc(player('bob'), 'registrations/r1')));
    await assertSucceeds(getDoc(doc(admin(), 'registrations/r1')));
  });
  it('admin logs are admin-read, never client-write', async () => {
    await assertFails(getDoc(doc(player(), 'adminLogs/l1')));
    await assertSucceeds(getDoc(doc(admin(), 'adminLogs/l1')));
    await assertFails(setDoc(doc(admin(), 'adminLogs/l2'), { action: 'y' }));
  });
});

describe('notifications', () => {
  it('owner may only mark as read', async () => {
    await assertSucceeds(updateDoc(doc(player(), 'notifications/alice/items/n1'), { readAt: 1 }));
    await assertFails(updateDoc(doc(player(), 'notifications/alice/items/n1'), { title: 'changed' }));
    await assertFails(getDoc(doc(player('bob'), 'notifications/alice/items/n1')));
  });
});

describe('server-only collections', () => {
  it('invites, team names and registration locks are not accessible to clients', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'teamInvites/t1_alice'), { toUserId: 'alice' });
      await setDoc(doc(ctx.firestore(), 'tournaments/t1/regLocks/alice'), { registrationId: 'r1' });
    });
    await assertFails(getDoc(doc(player(), 'teamInvites/t1_alice')));
    await assertFails(getDoc(doc(player(), 'tournaments/t1/regLocks/alice')));
    await assertFails(setDoc(doc(player(), 'teamNames/x'), { teamId: 'y' }));
  });
  it('tournaments are public to read but not writable', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => { await setDoc(doc(ctx.firestore(), 'tournaments/t1'), { name: 'x' }); });
    await assertSucceeds(getDoc(doc(anon(), 'tournaments/t1')));
    await assertFails(setDoc(doc(admin(), 'tournaments/t1'), { name: 'hack' }));
  });
});

describe('rankings and standings', () => {
  it('are public to read and never client-writable', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'leaderboards/ALL_player/entries/u1'), { points: 10 });
      await setDoc(doc(ctx.firestore(), 'standings/t1/entries/r1'), { points: 10 });
    });
    await assertSucceeds(getDoc(doc(anon(), 'leaderboards/ALL_player/entries/u1')));
    await assertSucceeds(getDoc(doc(anon(), 'standings/t1/entries/r1')));
    await assertFails(setDoc(doc(admin(), 'leaderboards/ALL_player/entries/u1'), { points: 9999 }));
    await assertFails(updateDoc(doc(player(), 'standings/t1/entries/r1'), { points: 9999 }));
  });
  it('players cannot edit their own stats', async () => {
    await assertFails(updateDoc(doc(player(), 'users/alice'), { 'stats.points': 9999 }));
  });
  it('unknown collections are denied', async () => {
    await assertFails(getDoc(doc(player(), 'somethingElse/x')));
  });
});
