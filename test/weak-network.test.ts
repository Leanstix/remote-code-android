/// <reference types="node" />
import './support/native';
import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import React from 'react';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import { changes, mark } from '../src/changes';
import { Session } from '../src/Session';
import { useFollowing } from '../src/useFollowing';
import { useRelay } from '../src/useRelay';
import { Socket } from './support/relay';

const chat = { id: 'chat', deviceId: 'device', deviceName: 'Laptop', name: 'Claude Code · Fix the cart', kind: 'chat' as const, interactive: true, provider: 'claude' as const };
const shown = (...said: string[]) => JSON.stringify({ type: 'screen', sourceId: 'chat', text: said.join('\n'), messages: said.map(text => ({ who: 'assistant', text })) });
const long = 'The cart now keeps its items when the page is loaded again, which the tests prove.';

async function open(t: TestContext) {
  t.mock.method(console, 'error', () => {}); t.mock.timers.enable({ apis: ['setTimeout'] });
  const previous = (globalThis as any).WebSocket; (globalThis as any).WebSocket = Socket; Socket.all = [];
  let relay!: ReturnType<typeof useRelay>, view!: ReactTestRenderer; const kept = { drafts: {}, keys: {} };
  function Harness() { relay = useRelay('https://relay.example', 'token'); return relay.selected ? React.createElement(Session, { relay, selected: relay.selected, kept, onShare() {} }) : null; }
  await act(async () => { view = create(React.createElement(Harness)); });
  t.after(async () => { await act(async () => { view.unmount(); }); (globalThis as any).WebSocket = previous; });
  const socket = () => Socket.all.at(-1)!, text = (node: ReactTestInstance | string): string => typeof node === 'string' ? node : node.children.map(text).join('');
  const raw = (value: string) => act(async () => { socket().onmessage?.({ data: value }); }), tell = (value: object) => raw(JSON.stringify(value));
  const connect = async (source: object = chat) => { await act(async () => { socket().open(); }); await tell({ type: 'ready', protocolVersion: 1, inputInterval: 0 }); await tell({ type: 'sources', sources: [source] }); };
  await connect(); await act(async () => { relay.select(relay.sources[0]); }); await tell({ type: 'subscribed', deviceId: 'device', sourceId: 'chat' });
  return { socket, raw, tell, connect, screen: () => text(view.root), relay: () => relay, box: () => view.root.find(node => node.type === 'TextInput' as any).props,
    send: () => view.root.find(node => node.type === 'Pressable' as any && node.props.accessibilityLabel === 'Send').props,
    change: (before: string, after: string) => tell({ type: 'screen.changes', sourceId: 'chat', steps: changes(before, after) }),
    drop: async () => { await act(async () => { socket().remoteClose(1006); }); }, again: () => act(async () => { t.mock.timers.tick(3000); }) };
}

test('MOBILE-WEAK what is new is added to what is already there', async t => {
  const f = await open(t), first = shown(long), second = shown(long, 'The tests pass 🎉'), third = shown(long, 'The tests pass 🎉', 'Pushed.');
  await f.raw(first); await f.change(first, second); await f.change(second, third);
  assert.match(f.screen(), /loaded again/); assert.match(f.screen(), /The tests pass 🎉/); assert.match(f.screen(), /Pushed\./);
});

test('MOBILE-WEAK after a lost connection everything stays readable and only what is new is asked for', async t => {
  const f = await open(t), first = shown(long), second = shown(long, 'Written while you were gone');
  await f.raw(first); await act(async () => { f.box().onChangeText('Now the footer'); }); await f.drop();
  assert.match(f.screen(), /loaded again/); assert.match(f.screen(), /Reconnecting/); assert.doesNotMatch(f.screen(), /Opening the conversation/);
  assert.equal(f.box().editable, true); assert.equal(f.box().value, 'Now the footer'); assert.equal(f.send().disabled, true, 'nothing is sent into the void');
  await f.again(); await f.connect(); const asked = f.socket().sent.length;
  await f.tell({ type: 'sources', sources: [{ ...chat, status: 'working' }] }); assert.equal(f.socket().sent.length, asked, 'the list changes while the answer is on its way, and one answer is enough');
  assert.deepEqual(f.socket().sent.at(-1), { type: 'subscribe', deviceId: 'device', sourceId: 'chat', changes: true, holds: mark(first) });
  await f.tell({ type: 'subscribed', deviceId: 'device', sourceId: 'chat', kept: true }); await f.change(first, second);
  assert.match(f.screen(), /Written while you were gone/); assert.equal(f.box().value, 'Now the footer'); assert.equal(f.send().disabled, false);
});

test('MOBILE-WEAK changes that belong to another screen are never shown', async t => {
  const f = await open(t), first = shown(long); await f.raw(first);
  await f.tell({ type: 'screen.changes', sourceId: 'chat', steps: [[0, 100_000]] });
  assert.deepEqual(f.socket().sent.at(-1), { type: 'subscribe', deviceId: 'device', sourceId: 'chat', changes: true }, 'all of it is asked for');
  await f.tell({ type: 'screen.changes', sourceId: 'chat', steps: ['Wrong'] }); assert.equal(Socket.all.length, 1); assert.equal(f.socket().readyState, 1);
  await f.tell({ type: 'subscribed', deviceId: 'device', sourceId: 'chat' }); await f.raw(shown(long, 'Right again')); assert.match(f.screen(), /Right again/); assert.doesNotMatch(f.screen(), /Wrong/);
});

test('MOBILE-WEAK a computer that lost its connection is said to be coming back, and nothing is sent to it', async t => {
  const f = await open(t); await f.raw(shown(long)); await act(async () => { f.box().onChangeText('Go on'); });
  await f.tell({ type: 'sources', sources: [{ ...chat, away: true }] });
  assert.match(f.screen(), /Laptop is reconnecting/); assert.match(f.screen(), /loaded again/); assert.equal(f.send().disabled, true); assert.equal(f.box().editable, true);
  await f.tell({ type: 'sources', sources: [chat] }); assert.doesNotMatch(f.screen(), /is reconnecting/); assert.equal(f.send().disabled, false); assert.equal(f.box().value, 'Go on');
});

test('MOBILE-WEAK the newest stays in view while the rest of a long conversation arrives, until the reader moves up', async t => {
  let at!: ReturnType<typeof useFollowing>, view!: ReactTestRenderer; function Harness() { at = useFollowing(60); return null; }
  await act(async () => { view = create(React.createElement(Harness)); }); t.after(() => act(async () => { view.unmount(); }));
  at.moved(0, 700, 700); assert.equal(at.end, true); at.moved(0, 3000, 700); assert.equal(at.end, true, 'more appeared above'); at.moved(2300, 3000, 700); at.moved(100, 2900, 700); assert.equal(at.end, true, 'it was shorter for a moment');
  at.moved(2200, 2900, 700); at.moved(1500, 2900, 700); assert.equal(at.end, false, 'the reader moved up'); at.moved(1500, 3000, 700); at.moved(1600, 3000, 700); assert.equal(at.end, false, 'and stays there');
  at.moved(2290, 3000, 700); assert.equal(at.end, true, 'until they are back'); at.moved(0, 3000, 700); at.start(); assert.equal(at.end, true, 'another conversation starts at its end');
});
