/// <reference types="node" />
import './support/native';
import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import React from 'react';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import { Session } from '../src/Session';
import { useRelay } from '../src/useRelay';
import { Socket } from './support/relay';
import { changeAppState, microphone } from './support/react-native';

const chat = { id: 'chat', deviceId: 'device', deviceName: 'Laptop', name: 'Claude Code · Fix the cart', kind: 'chat' as const, interactive: true, provider: 'claude' as const, dictation: 100 as number | undefined };
const kept = () => ({ drafts: {} as Record<string, string>, keys: {} });

async function open(t: TestContext, source = chat) {
  t.mock.method(console, 'error', () => {}); t.mock.timers.enable({ apis: ['setTimeout'] });
  const previous = (globalThis as any).WebSocket; (globalThis as any).WebSocket = Socket; Socket.all = [];
  Object.assign(microphone, { streams: [], awake: false, broken: false, ask: async () => ({ granted: true }) });
  let relay!: ReturnType<typeof useRelay>, view!: ReactTestRenderer; const keep = kept();
  function Harness() { relay = useRelay('https://relay.example', 'token'); return relay.selected ? React.createElement(Session, { relay, selected: relay.selected, kept: keep, onShare() {} }) : null; }
  await act(async () => { view = create(React.createElement(Harness)); });
  t.after(async () => { await act(async () => { view.unmount(); }); (globalThis as any).WebSocket = previous; });
  const socket = () => Socket.all.at(-1)!;
  const tell = (value: object) => act(async () => { socket().message(value); });
  const connect = async () => { await act(async () => { socket().open(); socket().message({ type: 'ready', protocolVersion: 1, inputInterval: 0 }); socket().message({ type: 'sources', sources: [source] }); }); };
  const subscribed = async () => { await tell({ type: 'subscribed', deviceId: 'device', sourceId: 'chat' }); await tell({ type: 'screen', sourceId: 'chat', text: 'Ready' }); };
  await connect(); await act(async () => { relay.select(relay.sources[0]); }); await subscribed();
  const text = (node: ReactTestInstance | string): string => typeof node === 'string' ? node : node.children.map(text).join('');
  const named = (label: string) => view.root.findAll(node => node.type === 'Pressable' as any && (node.props.accessibilityLabel ?? text(node)) === label);
  const press = async (label: string) => { const [found, ...rest] = named(label); assert.ok(found && !rest.length, `${label}; screen: ${text(view.root)}`); assert.ok(!found.props.disabled, `${label} is disabled`); await act(async () => { found.props.onPress(); }); };
  return { socket, tell, connect, subscribed, press, unmount: () => act(async () => { view.unmount(); }), offered: (label: string) => named(label).length === 1, screen: () => text(view.root),
    box: () => view.root.find(node => node.type === 'TextInput' as any).props,
    pieces: () => socket().sent.filter(message => message.type === 'dictate'),
    say: (seconds: number) => act(async () => { microphone.streams.at(-1).say(seconds); }),
    answer: (extra: object = {}) => tell({ type: 'result', requestId: socket().sent.filter(message => message.type === 'dictate').at(-1).requestId, ok: true, ...extra }) };
}

test('DICTATION sends what is said while it is said and puts the text in the message box', async t => {
  const f = await open(t); await act(async () => { f.box().onChangeText('Fix the footer'); });
  await f.press('Dictate'); assert.equal(microphone.awake, true, 'a sleeping phone would stop it'); assert.ok(f.offered('Cancel dictation')); assert.ok(!f.offered('Send'));
  await f.say(1); assert.equal(f.pieces().length, 0, 'a second is not worth a trip'); await f.say(2); assert.equal(f.pieces().length, 1); assert.match(f.screen(), /0:03/);
  await f.say(3); assert.equal(f.pieces().length, 1, 'one at a time'); await f.answer(); assert.equal(f.pieces().length, 2);
  await f.press('Finish dictation'); assert.equal(microphone.awake, false); assert.equal(microphone.streams[0].on, false); assert.equal(microphone.streams[0].released, true); assert.match(f.screen(), /Writing/);
  await f.answer(); assert.equal(f.pieces().length, 3); await f.answer({ text: 'and the header too' });
  assert.equal(f.box().value, 'Fix the footer and the header too'); assert.ok(f.offered('Dictate')); assert.ok(f.offered('Send')); assert.ok(!f.socket().sent.some(message => message.type === 'input'), 'it is sent only by hand');
  const pieces = f.pieces(); assert.deepEqual(pieces.map(piece => piece.last), [false, false, true]); assert.equal(new Set(pieces.map(piece => piece.dictationId)).size, 1); assert.match(pieces[0].language, /^[a-z]{2,3}$/);
  const sound = Buffer.concat(pieces.map(piece => Buffer.from(piece.audio, 'base64'))); assert.equal(sound.length, 6 * 16_000); assert.equal(new Set(sound).size, 1);
});

test('DICTATION goes on when the question about the microphone interrupted the connection', async t => {
  const f = await open(t); let answer = (_: { granted: boolean }) => {};
  microphone.ask = () => new Promise(resolve => { answer = resolve; });
  await f.press('Dictate'); await act(async () => { changeAppState('background'); }); await act(async () => { answer({ granted: true }); }); assert.equal(microphone.streams.length, 0);
  await act(async () => { changeAppState('active'); }); await f.connect(); await f.subscribed();
  assert.equal(microphone.streams.length, 1); assert.ok(f.offered('Finish dictation')); assert.doesNotMatch(f.screen(), /connection was lost/);
  await f.press('Finish dictation'); await f.answer({ text: 'Hello' }); assert.equal(f.box().value, 'Hello');
});

test('DICTATION does not start by itself long after the question', async t => {
  const f = await open(t); let answer = (_: { granted: boolean }) => {}; t.after(() => changeAppState('active'));
  microphone.ask = () => new Promise(resolve => { answer = resolve; });
  await f.press('Dictate'); await act(async () => { changeAppState('background'); }); await act(async () => { answer({ granted: true }); });
  const later = Date.now() + 60_000; t.mock.method(Date, 'now', () => later); await act(async () => { changeAppState('active'); });
  assert.equal(microphone.streams.length, 0); assert.match(f.screen(), /Tap Dictate to speak/);
});

test('DICTATION goes on while the connection is gone, and nothing that was said is missing or counted twice', async t => {
  const f = await open(t); await f.press('Dictate'); await f.say(3); const first = f.pieces()[0]; assert.equal(first.part, 0);
  await act(async () => { f.socket().remoteClose(1006); });
  assert.equal(microphone.streams[0].on, true, 'it keeps listening'); assert.ok(f.offered('Finish dictation')); assert.doesNotMatch(f.screen(), /arrived|connection was lost/);
  await f.say(3); await f.press('Finish dictation'); assert.equal(microphone.streams[0].on, false); assert.match(f.screen(), /Waiting for signal/);
  await act(async () => { t.mock.timers.tick(3000); }); await f.connect(); await f.subscribed(); assert.match(f.screen(), /Writing/);
  const { requestId: _, ...again } = f.pieces()[0], { requestId: __, ...before } = first; assert.deepEqual(again, before, 'a piece whose fate is unknown is sent again');
  // The computer is the one that is away now.
  await f.answer({ ok: false, error: 'Laptop has a weak connection', retry: true }); assert.equal(f.pieces().length, 1);
  await act(async () => { t.mock.timers.tick(2000); }); assert.equal(f.pieces().length, 2); assert.equal(f.pieces()[1].part, 0);
  await f.answer(); assert.equal(f.pieces()[2].part, 1); assert.equal(f.pieces()[2].last, true); await f.answer({ text: 'All six seconds' });
  assert.equal(f.box().value, 'All six seconds'); assert.ok(!f.socket().sent.some(message => message.type === 'input'));
});

test('DICTATION leaving the app ends the recording, and its text is there on return', async t => {
  const f = await open(t); t.after(() => changeAppState('active')); await f.press('Dictate'); await f.say(1);
  await act(async () => { changeAppState('background'); }); assert.equal(microphone.streams[0].on, false); assert.equal(microphone.awake, false);
  await act(async () => { changeAppState('active'); }); await f.connect(); await f.subscribed();
  assert.equal(f.pieces().length, 1); assert.equal(f.pieces()[0].last, true); await f.answer({ text: 'One second' }); assert.equal(f.box().value, 'One second');
});

test('DICTATION gives up on a connection that stays gone', async t => {
  const f = await open(t); await f.press('Dictate'); await f.say(1); await act(async () => { f.socket().remoteClose(1006); }); await f.press('Finish dictation');
  const later = Date.now() + 301_000; t.mock.method(Date, 'now', () => later); await act(async () => { t.mock.timers.tick(300_000); });
  assert.match(f.screen(), /The connection was gone for too long/); assert.ok(!f.offered('Finish dictation'));
});

test('DICTATION says why it failed: refused, busy, unheard, or stopped on the computer', async t => {
  const f = await open(t);
  microphone.ask = async () => ({ granted: false }); await f.press('Dictate'); assert.match(f.screen(), /in your phone's settings/);
  microphone.ask = async () => ({ granted: true }); microphone.broken = true; await f.press('Dictate'); assert.match(f.screen(), /Another app may be using it/); assert.equal(microphone.streams.at(-1).released, true);
  microphone.broken = false; await f.press('Dictate'); await f.press('Finish dictation'); await f.answer({ text: '' }); assert.match(f.screen(), /Nothing was heard/);
  await f.press('Dictate'); assert.doesNotMatch(f.screen(), /Nothing was heard/); await f.press('Finish dictation'); await f.answer({ ok: false, error: 'Laptop stopped turning speech into text.' }); assert.match(f.screen(), /stopped turning speech/); assert.equal(f.box().value, '');
});

test('DICTATION cancelling or leaving the conversation writes nothing and lets go of the microphone', async t => {
  const f = await open(t); await f.press('Dictate'); await f.say(1); await f.press('Cancel dictation');
  assert.equal(microphone.streams[0].on, false); assert.equal(f.pieces().length, 0); assert.ok(f.offered('Dictate'));
  await f.press('Dictate'); await f.unmount(); assert.equal(microphone.streams[1].on, false); assert.equal(microphone.awake, false);
});

test('DICTATION stops by itself after five minutes', async t => {
  const f = await open(t); await f.press('Dictate'); await f.say(300); assert.equal(microphone.streams[0].on, false);
  while (!f.pieces().at(-1).last) await f.answer(); assert.ok(f.pieces().every(piece => piece.audio.length <= 200_000)); await f.answer({ text: 'All of it' }); assert.equal(f.box().value, 'All of it');
});

test('DICTATION is set up from the app with its size said first', async t => {
  const f = await open(t, { ...chat, dictation: 0 }); const prepared = () => f.socket().sent.filter(message => message.type === 'prepareDictation');
  await f.press('Dictate'); assert.match(f.screen(), /Laptop turns what you say into text by itself.*160 MB/); assert.equal(prepared().length, 0);
  await f.press('Download'); await f.tell({ type: 'result', requestId: prepared()[0].requestId, ok: true });
  await f.tell({ type: 'sources', sources: [{ ...chat, dictation: 37 }] }); assert.match(f.screen(), /Downloading, 37%/);
  await act(async () => { t.mock.timers.tick(60_000); }); assert.match(f.screen(), /The download stopped/); await f.press('Continue the download'); assert.equal(prepared().length, 2);
  await f.tell({ type: 'sources', sources: [chat] }); assert.match(f.screen(), /Dictation is ready/); await f.press('Done'); await f.press('Dictate'); assert.equal(microphone.streams.length, 1);
});

test('DICTATION is not offered by computers that cannot do it', async t => {
  const f = await open(t, { ...chat, dictation: undefined }); assert.ok(f.offered('Send')); assert.ok(!f.offered('Dictate'));
});
