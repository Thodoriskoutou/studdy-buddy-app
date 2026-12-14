import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, setDoc } from 'firebase/firestore';
import { getBytes, ref, uploadBytes } from 'firebase/storage';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

let env: RulesTestEnvironment;
const read = (p: string) => readFileSync(fileURLToPath(new URL(p, import.meta.url)), 'utf8');
const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-study-buddy',
    firestore: { rules: read('../../../firestore.rules') },
    storage: { rules: read('../../../storage.rules') },
  });
});

afterAll(async () => {
  await env?.cleanup();
});

beforeEach(async () => {
  await env.clearFirestore();
  await env.clearStorage();
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'matches/leo_maya'), { members: ['leo', 'maya'], status: 'active' });
    await setDoc(doc(ctx.firestore(), 'matches/maya_tom'), { members: ['maya', 'tom'], status: 'blocked' });
    await uploadBytes(ref(ctx.storage(), 'photos/maya/p1.jpg'), jpeg, { contentType: 'image/jpeg' });
    await uploadBytes(ref(ctx.storage(), 'exports/maya/data.zip'), jpeg, { contentType: 'application/zip' });
  });
});

const storageAs = (uid: string) => env.authenticatedContext(uid).storage();

describe('uploads inbox', () => {
  it('owner can upload an image', () =>
    assertSucceeds(uploadBytes(ref(storageAs('maya'), 'uploads/maya/a1'), jpeg, { contentType: 'image/jpeg' })));
  it('cannot upload into someone else’s inbox', () =>
    assertFails(uploadBytes(ref(storageAs('leo'), 'uploads/maya/a1'), jpeg, { contentType: 'image/jpeg' })));
  it('only images are accepted', () =>
    assertFails(uploadBytes(ref(storageAs('maya'), 'uploads/maya/a2'), jpeg, { contentType: 'application/pdf' })));
  it('files must be under 8 MB', () =>
    assertFails(
      uploadBytes(ref(storageAs('maya'), 'uploads/maya/a3'), new Uint8Array(8 * 1024 * 1024 + 1), { contentType: 'image/jpeg' }),
    ));
  it('nobody reads the inbox', () => assertFails(getBytes(ref(storageAs('maya'), 'uploads/maya/a1'))));
});

describe('clean photos', () => {
  it('owner and matches can read', async () => {
    await assertSucceeds(getBytes(ref(storageAs('maya'), 'photos/maya/p1.jpg')));
    await assertSucceeds(getBytes(ref(storageAs('leo'), 'photos/maya/p1.jpg')));
  });
  it('strangers and signed-out users cannot', async () => {
    await assertFails(getBytes(ref(storageAs('sara'), 'photos/maya/p1.jpg')));
    await assertFails(getBytes(ref(env.unauthenticatedContext().storage(), 'photos/maya/p1.jpg')));
  });
  it('a blocked match loses access', () => assertFails(getBytes(ref(storageAs('tom'), 'photos/maya/p1.jpg'))));
  it('the app never writes photos/', () =>
    assertFails(uploadBytes(ref(storageAs('maya'), 'photos/maya/p2.jpg'), jpeg, { contentType: 'image/jpeg' })));
});

describe('data exports', () => {
  it('are reachable only through the signed link, not the app', async () => {
    await assertFails(getBytes(ref(storageAs('maya'), 'exports/maya/data.zip')));
    await assertFails(getBytes(ref(storageAs('leo'), 'exports/maya/data.zip')));
    await assertFails(uploadBytes(ref(storageAs('maya'), 'exports/maya/x.zip'), jpeg, { contentType: 'application/zip' }));
  });
});
