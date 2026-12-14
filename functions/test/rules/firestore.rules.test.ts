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
    await setDoc(doc(db, 'matches/leo_maya'), { members: ['leo', 'maya'], status: 'active' });
    await setDoc(doc(db, 'matches/leo_sara'), { members: ['leo', 'sara'], status: 'blocked' });
    await setDoc(doc(db, 'entitlements/maya'), { pro: false });
    await setDoc(doc(db, 'locations/maya'), { cell: 'sx3abc' });
  });
});

const as = (uid: string) => env.authenticatedContext(uid).firestore();
const anon = () => env.unauthenticatedContext().firestore();

describe('users', () => {
  it('owner can read their private doc', () => assertSucceeds(getDoc(doc(as('maya'), 'users/maya'))));
  it('others cannot read it', () => assertFails(getDoc(doc(as('leo'), 'users/maya'))));
  it('owner can change settings', () => assertSucceeds(updateDoc(doc(as('maya'), 'users/maya'), { settings: { haptics: false } })));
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
  it('members can read their match', () => assertSucceeds(getDoc(doc(as('maya'), 'matches/leo_maya'))));
  it('others cannot', () => assertFails(getDoc(doc(as('sara'), 'matches/leo_maya'))));
  it('members can send a message as themselves', () =>
    assertSucceeds(
      setDoc(doc(as('maya'), 'matches/leo_maya/messages/m1'), { sender: 'maya', text: 'Library at 5?', createdAt: serverTimestamp() }),
    ));
  it('cannot send as someone else, empty, or extra fields', async () => {
    const db = as('maya');
    await assertFails(setDoc(doc(db, 'matches/leo_maya/messages/m2'), { sender: 'leo', text: 'hi', createdAt: serverTimestamp() }));
    await assertFails(setDoc(doc(db, 'matches/leo_maya/messages/m3'), { sender: 'maya', text: '', createdAt: serverTimestamp() }));
    await assertFails(
      setDoc(doc(db, 'matches/leo_maya/messages/m4'), { sender: 'maya', text: 'hi', createdAt: serverTimestamp(), read: true }),
    );
  });
  it('no messages in a blocked match', () =>
    assertFails(setDoc(doc(as('sara'), 'matches/leo_sara/messages/m1'), { sender: 'sara', text: 'hi', createdAt: serverTimestamp() })));
  it('non-members cannot write', () =>
    assertFails(setDoc(doc(as('sara'), 'matches/leo_maya/messages/m1'), { sender: 'sara', text: 'hi', createdAt: serverTimestamp() })));
  it('the app cannot create matches', () =>
    assertFails(setDoc(doc(as('sara'), 'matches/maya_sara'), { members: ['maya', 'sara'], status: 'active' })));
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
  it('rate limit counters are closed', () => assertFails(getDoc(doc(as('maya'), 'rateLimits/abc'))));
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
