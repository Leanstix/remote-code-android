/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { act } from 'react-test-renderer';
import { fixture, windowSource } from './support/relay';

const last = (f: { socket: { sent: any[] } }) => f.socket.sent.at(-1);

test('MOBILE-UNDELIVERED a refused message is returned once and never resent', async t => {
  const f = await fixture(t); await f.select(); await f.selectField();
  await act(async () => { f.state.input('typed on a phone'); });
  const count = f.socket.sent.length;
  await act(async () => { f.socket.message({ type: 'result', requestId: last(f).requestId, ok: false, error: 'Window lost focus' }); });
  assert.deepEqual(f.state.undelivered, { text: 'typed on a phone' });
  assert.equal(f.socket.sent.length, count);
});

test('MOBILE-UNDELIVERED retrying the same text and failing again returns it again', async t => {
  const f = await fixture(t); await f.select();
  const seen = new Set<object | null>();
  for (let attempt = 0; attempt < 2; attempt++) {
    await f.selectField();
    await act(async () => { f.state.input('same text'); });
    await act(async () => { f.socket.message({ type: 'result', requestId: last(f).requestId, ok: false }); });
    seen.add(f.state.undelivered);
  }
  assert.equal(seen.size, 2);
});

test('MOBILE-UNDELIVERED text in flight during a disconnect is returned with a warning', async t => {
  const f = await fixture(t); await f.select(); await f.selectField();
  await act(async () => { f.state.input('uncertain'); });
  await act(async () => { f.socket.remoteClose(1006); });
  assert.deepEqual(f.state.undelivered, { text: 'uncertain' });
  assert.match(f.state.notice, /before resending/);
});

test('MOBILE-UNDELIVERED delivered text and failed keys return nothing', async t => {
  const f = await fixture(t); await f.select(); await f.selectField();
  await act(async () => { f.state.input('delivered'); });
  await act(async () => { f.socket.message({ type: 'result', requestId: last(f).requestId, ok: true }); });
  await act(async () => { f.state.pressKey('Enter'); });
  await act(async () => { f.socket.message({ type: 'result', requestId: last(f).requestId, ok: false }); });
  await act(async () => { f.socket.remoteClose(1006); });
  assert.equal(f.state.undelivered, null);
});

for (const action of ['select', 'clear', 'rotate'] as const) {
  test(`MOBILE-UNDELIVERED text stays out of other sessions after ${action}`, async t => {
    const f = await fixture(t); await f.select(); await f.selectField();
    await act(async () => { f.state.input('private to one session'); });
    const { requestId } = last(f);
    if (action === 'rotate') await f.rotate();
    else await act(async () => { if (action === 'select') f.state.select({ ...windowSource, id: 'other' }); else f.state.clear(); });
    await act(async () => { f.socket.message({ type: 'result', requestId, ok: false }); });
    assert.equal(f.state.undelivered, null);
  });
}
