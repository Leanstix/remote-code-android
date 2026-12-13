/// <reference types="node" />
import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { act } from 'react-test-renderer';
import { fixture } from './support/relay';

// The relay disconnects a client that sends too often, so quick input is spaced out and joined.
async function paced(t: TestContext, ready: object) {
  const f = await fixture(t, ready, ['setTimeout', 'Date']);
  await act(async () => { t.mock.timers.tick(5000); });
  await f.select();
  return {
    f, input: () => f.socket.sent.filter(message => ['input', 'key', 'scroll', 'pointer', 'drag'].includes(message.type)),
    answer: () => act(async () => { f.socket.message({ type: 'result', requestId: f.socket.sent.at(-1).requestId, ok: true }); }),
    tick: (milliseconds: number) => act(async () => { t.mock.timers.tick(milliseconds); }),
  };
}

for (const [name, ready, interval] of [['the interval the relay asks for', { inputInterval: 50 }, 50], ['a safe interval with older relays', { inputInterval: undefined }, 200]] as const) {
  test(`MOBILE-PACE uses ${name}`, async t => {
    const p = await paced(t, ready);
    await act(async () => { p.f.state.type('a'); });
    assert.equal(p.input().length, 1, 'The first key is never delayed');
    await p.answer();
    await act(async () => { p.f.state.type('b'); p.f.state.type('c'); });
    await p.tick(interval - 1);
    assert.equal(p.input().length, 1);
    await p.tick(1);
    assert.deepEqual(p.input().map(message => message.text), ['a', 'bc']);
  });
}

test('MOBILE-PACE a message or drag never overtakes waiting keystrokes', async t => {
  const p = await paced(t, { inputInterval: 50 });
  await act(async () => { p.f.state.type('a'); });
  await p.answer();
  await act(async () => { p.f.state.type('b'); });
  assert.equal(p.f.state.input('message'), false);
  assert.equal(p.f.state.drag([{ x: 0, y: 0 }, { x: 1, y: 1 }], 500), true);
  assert.equal(p.input().length, 1);
  await p.tick(50);
  await p.answer();
  assert.deepEqual(p.input().map(message => message.text ?? message.type), ['a', 'b']);
  await p.tick(50);
  assert.equal(p.input().at(-1).type, 'drag');
  await p.answer();
  await act(async () => { assert.equal(p.f.state.input('message'), true); });
  assert.deepEqual(p.input().map(message => message.text ?? message.type), ['a', 'b', 'drag', 'message']);
});

test('MOBILE-PACE keystrokes still waiting are dropped when the session changes', async t => {
  const p = await paced(t, { inputInterval: 50 });
  await act(async () => { p.f.state.type('a'); });
  await p.answer();
  await act(async () => { p.f.state.type('b'); });
  await act(async () => { p.f.state.clear(); });
  await p.f.select({ ...p.f.state.sources[0] as any, id: 'other' });
  await p.tick(1000);
  assert.deepEqual(p.input().map(message => message.text), ['a']);
});

test('MOBILE-PACE steady typing stays well below the relay limit', async t => {
  const p = await paced(t, { inputInterval: 50 });
  for (let key = 0; key < 1000; key++) {
    await act(async () => { p.f.state.type('x'); });
    if (p.f.state.pending) await p.answer();
    await p.tick(10);
  }
  await p.answer(); await p.tick(50);
  assert.equal(p.input().map(message => message.text).join('').length, 1000);
  assert.ok(p.input().length <= 201, `${p.input().length} messages in ten seconds`);
});
