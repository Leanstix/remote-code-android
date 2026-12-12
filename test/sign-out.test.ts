/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { endSession, sessionKey } from '../src/session';

const session = { server: 'https://relay.example', token: 'token', user: { id: 'user', email: 'person@example.com' } };
const fail = async () => { throw new Error('unavailable'); };

test('SIGNOUT erases the saved credential and revokes it on the server', async () => {
  const calls: string[] = [];
  await endSession({ deleteItemAsync: async key => { calls.push(key); } }, session, async value => { calls.push(value.token); });
  assert.deepEqual(calls.sort(), [sessionKey, 'token'].sort());
});
test('SIGNOUT works offline when the credential can be erased', async () => {
  await endSession({ deleteItemAsync: async () => {} }, session, fail);
});
test('SIGNOUT works with locked storage when the server revokes the credential', async () => {
  let revoked = false;
  await endSession({ deleteItemAsync: fail }, session, async () => { revoked = true; });
  assert.equal(revoked, true);
});
test('SIGNOUT never reports success when the credential is still saved and valid', async () => {
  await assert.rejects(endSession({ deleteItemAsync: fail }, session, fail), /Could not sign out/);
});
test('SIGNOUT revokes through the authenticated logout route', async t => {
  t.mock.method(globalThis, 'fetch', async (url: any, options: any) => {
    assert.equal(url, 'https://relay.example/v1/auth/logout');
    assert.equal(options.method, 'POST'); assert.equal(options.headers.authorization, 'Bearer token');
    return new Response(null, { status: 204 });
  });
  await endSession({ deleteItemAsync: async () => {} }, session);
});
test('SIGNOUT does not wait for a hung server after erasing the credential', { timeout: 2000 }, async () => {
  await endSession({ deleteItemAsync: async () => {} }, session, () => new Promise(() => {}));
});
