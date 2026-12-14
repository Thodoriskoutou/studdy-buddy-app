import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { deleteDoc, doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

// One test per allowed and per forbidden action (security plan).
let env: RulesTestEnvironment;

const profile = {
  firstName: 'Maya',
  age: 21,
  schoolType: 'university',
  school: 'University of Macedonia',
  programme: 'Economics',
  level: "Bachelor's",
  strong: ['Accounting'],
  weak: ['Mathematics'],
  tags: [],
  bio: '',
  photos: [],
};

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-study-buddy',
    firestore: { rules: readFileSync(fileURLToPath(new URL('../../../firestore.rules', import.meta.url)), 'utf8') },
  });
});

afterAll(async () => {
  await env?.cleanup();
});

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'users/maya'), { birthdate: '2005-03-14', status: 'active', settings: {} });
    await setDoc(doc(db, 'profiles/maya'), profile);
    await setDoc(doc(db, 'profiles/leo'), { ...profile, firstName: 'Leo' });
    await setDoc(doc(db, 'profiles/sara'), { ...profile, firstName: 'Sara' });
    await setDoc(doc(db, 'matches/leo_maya'), { members: ['leo', 'maya'], status: 'active', read: { leo: 1, maya: 1 } });
    await setDoc(doc(db, 'matches/leo_maya/messages/m0'), { kind: 'text', sender: 'leo', text: 'Hi!' });
    await setDoc(doc(db, 'requests/sara_maya'), { from: 'sara', to: 'maya', status: 'pending' });
    await setDoc(doc(db, 'matches/leo_sara'), { members: ['leo', 'sara'], status: 'blocked' });
    await setDoc(doc(db, 'entitlements/maya'), { pro: false });
    await setDoc(doc(db, 'locations/maya'), { cell: 'sx3abc' });
    await setDoc(doc(db, 'admins/leo'), { addedAt: 1 });
    await setDoc(doc(db, 'reportEvidence/r0'), { messages: [] });
  });
});

const as = (uid: string) => env.authenticatedContext(uid).firestore();
const anon = () => env.unauthenticatedContext().firestore();

describe('users', () => {
  it('owner can read their private doc', () => assertSucceeds(getDoc(doc(as('maya'), 'users/maya'))));
  it('others cannot read it', () => assertFails(getDoc(doc(as('leo'), 'users/maya'))));
  it('owner can change settings', () => assertSucceeds(updateDoc(doc(as('maya'), 'users/maya'), { settings: { haptics: false } })));
  it('settings hold only known on/off switches', async () => {
    await assertSucceeds(updateDoc(doc(as('maya'), 'users/maya'), { 'settings.push': false }));
    await assertFails(updateDoc(doc(as('maya'), 'users/maya'), { 'settings.push': 'no' }));
    await assertFails(updateDoc(doc(as('maya'), 'users/maya'), { 'settings.admin': true }));
    await assertFails(updateDoc(doc(as('maya'), 'users/maya'), { settings: 'x' }));
  });
  it('owner cannot change birthdate or status', async () => {
    await assertFails(updateDoc(doc(as('maya'), 'users/maya'), { birthdate: '1990-01-01' }));
    await assertFails(updateDoc(doc(as('maya'), 'users/maya'), { status: 'active', settings: {} , extra: 1 }));
  });
  it('nobody creates or deletes a users doc from the app', async () => {
    await assertFails(setDoc(doc(as('newbie'), 'users/newbie'), { birthdate: '2000-01-01', settings: {} }));
    await assertFails(deleteDoc(doc(as('maya'), 'users/maya')));
  });
});

describe('blocks', () => {
  it('owner can block someone else', () =>
    assertSucceeds(setDoc(doc(as('maya'), 'users/maya/blocks/leo'), { at: serverTimestamp() })));
  it('cannot block yourself', () => assertFails(setDoc(doc(as('maya'), 'users/maya/blocks/maya'), { at: serverTimestamp() })));
  it('blocks carry only the time', () =>
    assertFails(setDoc(doc(as('maya'), 'users/maya/blocks/leo'), { at: serverTimestamp(), note: 'x' })));
  it('cannot read or write another user’s blocks', async () => {
    await assertFails(getDoc(doc(as('leo'), 'users/maya/blocks/leo')));
    await assertFails(setDoc(doc(as('leo'), 'users/maya/blocks/sara'), { at: serverTimestamp() }));
  });
});

describe('skips', () => {
  it('owner can skip someone, again later too', async () => {
    await assertSucceeds(setDoc(doc(as('maya'), 'users/maya/skips/sara'), { at: serverTimestamp() }));
    await assertSucceeds(setDoc(doc(as('maya'), 'users/maya/skips/sara'), { at: serverTimestamp() }));
  });
  it('skip time must be the server time', () => assertFails(setDoc(doc(as('maya'), 'users/maya/skips/sara'), { at: 1 })));
  it('cannot skip yourself or write someone else’s skips', async () => {
    await assertFails(setDoc(doc(as('maya'), 'users/maya/skips/maya'), { at: serverTimestamp() }));
    await assertFails(setDoc(doc(as('leo'), 'users/maya/skips/sara'), { at: serverTimestamp() }));
    await assertFails(getDoc(doc(as('leo'), 'users/maya/skips/sara')));
  });
});

describe('photo status', () => {
  it('owner can read it', () => assertSucceeds(getDoc(doc(as('maya'), 'users/maya/photoStatus/p1'))));
  it('others cannot, and nobody writes it from the app', async () => {
    await assertFails(getDoc(doc(as('leo'), 'users/maya/photoStatus/p1')));
    await assertFails(setDoc(doc(as('maya'), 'users/maya/photoStatus/p1'), { status: 'ready' }));
  });
});

describe('profiles', () => {
  it('owner can read their profile', () => assertSucceeds(getDoc(doc(as('maya'), 'profiles/maya'))));
  it('a match can read the profile', () => assertSucceeds(getDoc(doc(as('leo'), 'profiles/maya'))));
  it('a stranger cannot', () => assertFails(getDoc(doc(as('sara'), 'profiles/maya'))));
  it('signed-out users cannot', () => assertFails(getDoc(doc(anon(), 'profiles/maya'))));
  it('the owner edits only through updateProfile, never directly', async () => {
    await assertFails(updateDoc(doc(as('maya'), 'profiles/maya'), { bio: 'Night owl' }));
    await assertFails(updateDoc(doc(as('maya'), 'profiles/maya'), { age: 30 }));
    await assertFails(updateDoc(doc(as('maya'), 'profiles/maya'), { photos: ['x'] }));
  });
  it('nobody edits someone else’s profile or creates one from the app', async () => {
    await assertFails(updateDoc(doc(as('leo'), 'profiles/maya'), { bio: 'hi' }));
    await assertFails(setDoc(doc(as('newbie'), 'profiles/newbie'), profile));
  });
});

describe('matches and messages', () => {
  it('members can read their match and messages', async () => {
    await assertSucceeds(getDoc(doc(as('maya'), 'matches/leo_maya')));
    await assertSucceeds(getDoc(doc(as('maya'), 'matches/leo_maya/messages/m0')));
  });
  it('others cannot', async () => {
    await assertFails(getDoc(doc(as('sara'), 'matches/leo_maya')));
    await assertFails(getDoc(doc(as('sara'), 'matches/leo_maya/messages/m0')));
  });
  it('a blocked match no longer opens the other profile', () => assertFails(getDoc(doc(as('sara'), 'profiles/leo'))));
  it('messages are written only by functions', async () => {
    await assertFails(
      setDoc(doc(as('maya'), 'matches/leo_maya/messages/m1'), { sender: 'maya', text: 'Library at 5?', createdAt: serverTimestamp() }),
    );
    await assertFails(updateDoc(doc(as('leo'), 'matches/leo_maya/messages/m0'), { text: 'edited' }));
    await assertFails(deleteDoc(doc(as('leo'), 'matches/leo_maya/messages/m0')));
  });
  it('a member can mark the chat read for themselves only', async () => {
    await assertSucceeds(updateDoc(doc(as('maya'), 'matches/leo_maya'), { 'read.maya': serverTimestamp() }));
    await assertFails(updateDoc(doc(as('maya'), 'matches/leo_maya'), { 'read.leo': serverTimestamp() }));
    await assertFails(updateDoc(doc(as('maya'), 'matches/leo_maya'), { 'read.maya': 5 }));
    await assertFails(updateDoc(doc(as('maya'), 'matches/leo_maya'), { status: 'ended', 'read.maya': serverTimestamp() }));
    await assertFails(updateDoc(doc(as('sara'), 'matches/leo_maya'), { 'read.sara': serverTimestamp() }));
  });
  it('the app cannot create matches', () =>
    assertFails(setDoc(doc(as('sara'), 'matches/maya_sara'), { members: ['maya', 'sara'], status: 'active' })));
});

describe('requests', () => {
  it('sender and receiver can read', async () => {
    await assertSucceeds(getDoc(doc(as('sara'), 'requests/sara_maya')));
    await assertSucceeds(getDoc(doc(as('maya'), 'requests/sara_maya')));
  });
  it('others cannot, and nobody writes from the app', async () => {
    await assertFails(getDoc(doc(as('leo'), 'requests/sara_maya')));
    await assertFails(updateDoc(doc(as('maya'), 'requests/sara_maya'), { status: 'accepted' }));
    await assertFails(setDoc(doc(as('maya'), 'requests/maya_leo'), { from: 'maya', to: 'leo', status: 'pending' }));
  });
});

describe('server-only data', () => {
  it('owner can read their entitlement but not write it', async () => {
    await assertSucceeds(getDoc(doc(as('maya'), 'entitlements/maya')));
    await assertFails(setDoc(doc(as('maya'), 'entitlements/maya'), { pro: true }));
  });
  it('nobody, not even the owner, reads or writes locations', async () => {
    await assertFails(getDoc(doc(as('maya'), 'locations/maya')));
    await assertFails(setDoc(doc(as('maya'), 'locations/maya'), { cell: 'u0abc1' }));
  });
  it('an admin can see only that they are one; nobody writes admins', async () => {
    await assertSucceeds(getDoc(doc(as('leo'), 'admins/leo')));
    await assertFails(getDoc(doc(as('maya'), 'admins/leo')));
    await assertFails(setDoc(doc(as('maya'), 'admins/maya'), { addedAt: 1 }));
  });
  it('report evidence and deletion follow-ups are server only', async () => {
    await assertFails(getDoc(doc(as('leo'), 'reportEvidence/r0')));
    await assertFails(getDoc(doc(as('maya'), 'deletionFollowUps/maya')));
  });
  it('rate limit counters and push tokens are closed', async () => {
    await assertFails(getDoc(doc(as('maya'), 'rateLimits/abc')));
    await assertFails(getDoc(doc(as('maya'), 'pushTokens/maya')));
    await assertFails(setDoc(doc(as('maya'), 'pushTokens/maya'), { tokens: [] }));
  });
});

describe('reports', () => {
  const report = { reporter: 'maya', reported: 'leo', reason: 'spam', details: '', createdAt: serverTimestamp() };
  it('can report someone as yourself', () => assertSucceeds(setDoc(doc(as('maya'), 'reports/r1'), report)));
  it('cannot report as someone else or report yourself', async () => {
    await assertFails(setDoc(doc(as('sara'), 'reports/r2'), report));
    await assertFails(setDoc(doc(as('maya'), 'reports/r3'), { ...report, reported: 'maya' }));
  });
  it('nobody can read reports', async () => {
    await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'reports/r9'), { reporter: 'maya' }));
    await assertFails(getDoc(doc(as('maya'), 'reports/r9')));
  });
});
