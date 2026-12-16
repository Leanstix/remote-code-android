/// <reference types="node" />
import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { act } from 'react-test-renderer';
import { Socket, fixture, windowSource } from './support/relay';

const start = (t: TestContext, ready: object = { heartbeat: true }) => fixture(t, ready, ['setTimeout', 'setInterval']);
const tick = (t: TestContext, milliseconds: number) => act(async () => { t.mock.timers.tick(milliseconds); });
const pings = (socket: Socket) => socket.sent.filter(message => message.type === 'ping').length;

test('MOBILE-HEARTBEAT answered pings keep one live connection', async t => {
  const f = await start(t);
  for (let count = 1; count <= 5; count++) {
    await tick(t, 15_000);
    assert.equal(pings(f.socket), count);
    await act(async () => { f.socket.message({ type: 'pong' }); });
  }
  assert.equal(Socket.all.length, 1);
  assert.equal(f.state.link, 'connected');
});

test('MOBILE-HEARTBEAT live output also proves the connection works', async t => {
  const f = await start(t);
  for (let count = 0; count < 4; count++) { await tick(t, 15_000); await act(async () => { f.socket.message({ type: 'sources', sources: [windowSource] }); }); }
  assert.equal(Socket.all.length, 1);
});

test('MOBILE-DEADLINK a network change clears stale pixels, reconnects and resubscribes without replaying input', async t => {
  const f = await start(t);
  await f.select();
  await act(async () => { assert.equal(f.state.pressKey('Enter'), true); });
  // A weak network may be silent for a while, and only a dead one for this long.
  for (let count = 0; count < 3; count++) await tick(t, 15_000);
  assert.equal(f.state.link, 'connected'); assert.ok(f.state.frame);
  await tick(t, 15_000);
  assert.equal(f.state.link, 'reconnecting');
  assert.equal(f.state.frame, null); assert.equal(f.state.ready, false); assert.equal(f.state.pending, false);
  await tick(t, 3000);
  assert.equal(Socket.all.length, 2);
  const second = Socket.all[1];
  await act(async () => { second.open(); second.message({ type: 'ready', protocolVersion: 1, heartbeat: true }); second.message({ type: 'sources', sources: [windowSource] }); });
  assert.deepEqual(second.sent.map(message => message.type), ['auth', 'subscribe']);
  await act(async () => { second.message({ type: 'subscribed', deviceId: windowSource.deviceId, sourceId: windowSource.id }); });
  assert.equal(f.state.ready, true);
});

test('MOBILE-DEADLINK messages and close events from the abandoned connection are ignored', async t => {
  const f = await start(t);
  f.socket.close = () => {}; // A dead link: the close event only arrives later.
  for (let count = 0; count < 4; count++) await tick(t, 15_000);
  await tick(t, 3000);
  const second = Socket.all[1];
  await act(async () => { second.open(); second.message({ type: 'ready', protocolVersion: 1 }); second.message({ type: 'sources', sources: [windowSource] }); });
  await act(async () => { f.socket.message({ type: 'sources', sources: [] }); f.socket.remoteClose(1006); });
  assert.equal(f.state.sources.length, 1);
  assert.equal(f.state.link, 'connected');
  await tick(t, 60_000);
  assert.equal(Socket.all.length, 2);
});

test('MOBILE-HANDSHAKE an unresponsive relay is retried and a rejected session is not', async t => {
  const f = await start(t);
  await act(async () => { f.socket.remoteClose(1011); });
  await tick(t, 3000);
  await act(async () => { Socket.all[1].open(); });
  await tick(t, 44_000);
  assert.equal(Socket.all.length, 2);
  await tick(t, 1000);
  assert.equal(f.state.link, 'reconnecting');
  await tick(t, 3000);
  assert.equal(Socket.all.length, 3);
  await act(async () => { Socket.all[2].open(); Socket.all[2].remoteClose(1008); });
  await tick(t, 120_000);
  assert.equal(Socket.all.length, 3);
  assert.equal(f.state.link, 'refused');
});

for (const heartbeat of [undefined, false]) {
  test(`MOBILE-HEARTBEAT relay with heartbeat ${heartbeat} is never pinged`, async t => {
    const f = await start(t, heartbeat === undefined ? {} : { heartbeat });
    await tick(t, 120_000);
    assert.equal(pings(f.socket), 0);
    assert.equal(Socket.all.length, 1);
  });
}

test('MOBILE-HEARTBEAT changing accounts stops the previous connection timers', async t => {
  const f = await start(t);
  await f.rotate();
  await tick(t, 15_000);
  assert.equal(pings(f.socket), 0);
  assert.equal(Socket.all.length, 2);
});
