/// <reference types="node" />
import './support/native';
import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import React from 'react';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import App from '../App';
import { sessionKey } from '../src/session';
import { Socket, frame, windowSource } from './support/relay';
import { alerts, storage } from './support/react-native';

const session = { token: 'account-token', expiresAt: 1, user: { id: 'user', email: 'person@example.com' } };
const saved = { server: 'https://relay.example', ...session };
const terminal = { ...windowSource, id: 'pane', name: 'Claude: refactor', kind: 'terminal' as const };

async function start(t: TestContext, options: { saved?: object; locked?: boolean; reply?: (path: string) => Response | Promise<Response> } = {}) {
  t.mock.method(console, 'error', () => {});
  const requests: { path: string; body: any; authorization?: string }[] = [];
  t.mock.method(globalThis, 'fetch', async (url: any, init: any) => {
    const path = String(url);
    requests.push({ path, body: init.body && JSON.parse(init.body), authorization: init.headers.authorization });
    return options.reply?.(path) ?? (path.endsWith('/auth/logout') ? new Response(null, { status: 204 })
      : new Response(JSON.stringify(path.endsWith('/me') ? { user: session.user } : session)));
  });
  const previous = (globalThis as any).WebSocket; (globalThis as any).WebSocket = Socket; Socket.all = [];
  storage.items.clear(); storage.locked = !!options.locked; alerts.length = 0;
  if (options.saved) storage.items.set(sessionKey, JSON.stringify(options.saved));
  let view!: ReactTestRenderer;
  await act(async () => { view = create(React.createElement(App)); });
  t.after(async () => { await act(async () => { view.unmount(); }); (globalThis as any).WebSocket = previous; storage.locked = false; });
  const text = (node: ReactTestInstance | string): string => typeof node === 'string' ? node : node.children.map(text).join('');
  const screen = () => text(view.root);
  const host = (type: string, match: (node: ReactTestInstance) => boolean) => {
    const found = view.root.findAll(node => node.type === type as any && match(node));
    assert.equal(found.length, 1, `Expected one ${type}; screen: ${screen()}`);
    return found[0];
  };
  const button = (label: string | RegExp) => host('Pressable', node => typeof label === 'string' ? text(node) === label : label.test(text(node)));
  const press = async (label: string | RegExp) => {
    const target = button(label);
    assert.ok(!target.props.disabled, `${label} is disabled`);
    await act(async () => { target.props.onPress(); });
  };
  const field = (label: string) => host('TextInput', node => node.props.accessibilityLabel === label);
  const type = (label: string, value: string) => act(async () => { field(label).props.onChangeText(value); });
  const connect = async (...sources: object[]) => {
    const socket = Socket.all.at(-1)!;
    await act(async () => { socket.open(); socket.message({ type: 'ready', protocolVersion: 1 }); socket.message({ type: 'sources', sources }); });
    return socket;
  };
  const open = async (source: typeof windowSource | typeof terminal) => {
    const socket = await connect(source);
    await press(new RegExp(source.name));
    await act(async () => { socket.message({ type: 'subscribed', deviceId: source.deviceId, sourceId: source.id }); });
    return socket;
  };
  return { view, requests, screen, host, button, press, field, type, connect, open };
}
const receive = (socket: Socket, message: object) => act(async () => { socket.message(message); });
const COMPOSER = 'Message to shared application';

test('SCREEN-SIGNIN signs in, stores the session securely and opens the workspace', async t => {
  const f = await start(t);
  await f.type('Server URL', ' https://relay.example/ '); await f.type('Email', 'person@example.com'); await f.type('Password', 'valid-password-123');
  await f.press('Sign in →');
  assert.deepEqual(f.requests, [{ path: 'https://relay.example/v1/auth/login', body: { email: 'person@example.com', password: 'valid-password-123' }, authorization: undefined }]);
  assert.equal(JSON.parse(storage.items.get(sessionKey)!).token, 'account-token');
  assert.doesNotMatch(storage.items.get(sessionKey)!, /valid-password/);
  assert.match(f.screen(), /Shared sources/);
});
test('SCREEN-SIGNIN password entry is hidden and insecure servers are refused before sending it', async t => {
  const f = await start(t);
  assert.equal(f.field('Password').props.secureTextEntry, true);
  await f.type('Server URL', 'http://relay.example'); await f.type('Password', 'valid-password-123');
  await f.press('Sign in →');
  assert.match(f.screen(), /Use an HTTPS server URL/); assert.equal(f.requests.length, 0);
});
test('SCREEN-SIGNIN a rejected login shows the reason and can be retried', async t => {
  const f = await start(t, { reply: () => new Response(JSON.stringify({ message: 'Email or password is incorrect' }), { status: 401 }) });
  await f.type('Server URL', 'https://relay.example'); await f.press('Sign in →');
  assert.match(f.screen(), /Email or password is incorrect/); assert.equal(f.button('Sign in →').props.disabled, false);
});
test('SCREEN-SIGNIN a locked keystore never pretends the session was saved', async t => {
  const f = await start(t); storage.locked = true;
  await f.type('Server URL', 'https://relay.example'); await f.press('Sign in →');
  assert.match(f.screen(), /Keystore locked/); assert.doesNotMatch(f.screen(), /Shared sources/);
});

test('SCREEN-RESTORE a saved session opens directly, including while offline', async t => {
  const f = await start(t, { saved, reply: () => { throw new TypeError('offline'); } });
  assert.match(f.screen(), /Waiting for your workstation/);
  assert.equal(Socket.all[0].url, 'wss://relay.example/v1/connect');
});
test('SCREEN-RESTORE an expired session returns to sign-in and is erased', async t => {
  const f = await start(t, { saved, reply: () => new Response('{}', { status: 401 }) });
  assert.match(f.screen(), /Sign in with the account/); assert.equal(storage.items.size, 0); assert.equal(Socket.all.length, 0);
});

test('SCREEN-SIGNOUT erases and revokes the session and closes the relay', async t => {
  const f = await start(t, { saved }); const socket = await f.connect();
  await f.press('Sign out');
  assert.match(f.screen(), /Sign in with the account/); assert.equal(storage.items.size, 0); assert.equal(socket.readyState, 3);
  assert.deepEqual(f.requests.at(-1), { path: 'https://relay.example/v1/auth/logout', body: {}, authorization: 'Bearer account-token' });
});
test('SCREEN-SIGNOUT failing completely keeps the account open and says why', async t => {
  const f = await start(t, { saved, reply: path => { if (path.endsWith('/logout')) throw new TypeError('offline'); return new Response(JSON.stringify({ user: session.user })); } });
  storage.locked = true;
  await f.press('Sign out');
  assert.deepEqual(alerts.map(alert => alert[0]), ['Still signed in']); assert.match(f.screen(), /Shared sources/);
});

test('SCREEN-SESSIONS lists every shared session with its workstation and access', async t => {
  const f = await start(t, { saved });
  await f.connect(terminal, { ...terminal, id: 'two', name: 'Codex: tests', interactive: false });
  assert.match(f.screen(), /Claude: refactor →Office · Interactive/); assert.match(f.screen(), /Codex: tests →Office · View only/);
});
test('SCREEN-TERMINAL shows output, sends a follow-up once, and clears only after accepting it', async t => {
  const f = await start(t, { saved }); const socket = await f.open(terminal);
  await receive(socket, { type: 'screen', sourceId: 'pane', text: 'Proceed? (y/n)' });
  assert.match(f.screen(), /Proceed\? \(y\/n\)/);
  assert.equal(f.button('Send ↵').props.disabled, true);
  await f.type(COMPOSER, 'yes\nthen run tests'); await f.press('Send ↵');
  assert.equal(f.field(COMPOSER).props.value, ''); assert.equal(f.button('Send ↵').props.disabled, true);
  const inputs = socket.sent.filter(message => message.type === 'input');
  assert.equal(inputs.length, 1); assert.deepEqual([inputs[0].text, inputs[0].enter], ['yes\nthen run tests', true]);
  await receive(socket, { type: 'result', requestId: inputs[0].requestId, ok: true });
  assert.match(f.screen(), /Input delivered to the terminal/);
});
test('SCREEN-UNDELIVERED a refused message returns to the composer but never replaces newer typing', async t => {
  const f = await start(t, { saved }); const socket = await f.open(terminal);
  for (const [typed, expected] of [['', 'first answer'], ['newer draft', 'newer draft']]) {
    await f.type(COMPOSER, 'first answer'); await f.press('Send ↵');
    if (typed) await f.type(COMPOSER, typed);
    await receive(socket, { type: 'result', requestId: socket.sent.at(-1).requestId, ok: false, error: 'Source is busy' });
    assert.equal(f.field(COMPOSER).props.value, expected); assert.match(f.screen(), /Source is busy/);
  }
});
test('SCREEN-KEYS quick keys reach the session and view-only sessions disable them', async t => {
  const f = await start(t, { saved }); const socket = await f.open(terminal);
  for (const [label, key] of [['Up', 'Up'], ['Enter', 'Enter'], ['Escape', 'Escape'], ['Interrupt', 'C-c']]) {
    await f.press(label); assert.equal(socket.sent.at(-1).key, key);
    await receive(socket, { type: 'result', requestId: socket.sent.at(-1).requestId, ok: true });
  }
  await receive(socket, { type: 'sources', sources: [{ ...terminal, interactive: false }] });
  for (const label of ['Enter', 'Interrupt', 'Send ↵', 'Keyboard shortcuts']) assert.equal(f.button(label).props.disabled, true, label);
  assert.equal(f.field(COMPOSER).props.editable, false);
});
test('SCREEN-BACK returning to the list stops showing the session', async t => {
  const f = await start(t, { saved }); const socket = await f.open(terminal);
  await f.press('‹ Shared sources');
  await receive(socket, { type: 'screen', sourceId: 'pane', text: 'private output' });
  assert.doesNotMatch(f.screen(), /private output/); assert.match(f.screen(), /Claude: refactor →/);
});

test('SCREEN-SHORTCUTS quick and custom combinations are sent and invalid keys are blocked', async t => {
  const f = await start(t, { saved }); const socket = await f.open(terminal);
  const settle = () => receive(socket, { type: 'result', requestId: socket.sent.at(-1).requestId, ok: true });
  await f.press('Keyboard shortcuts'); await f.press('Command palette');
  assert.deepEqual([socket.sent.at(-1).key, socket.sent.at(-1).modifiers], ['P', ['Primary', 'Shift']]); await settle();
  await f.press('Keyboard shortcuts');
  await f.type('Shortcut key', '$'); assert.equal(f.button('Send shortcut').props.disabled, true);
  await f.type('Shortcut key', 'r'); await f.press('Ctrl / ⌘'); await f.press('Ctrl'); await f.press('Alt'); await f.press('Send shortcut');
  assert.deepEqual([socket.sent.at(-1).key, socket.sent.at(-1).modifiers], ['R', ['Control', 'Alt']]);
  assert.equal(f.view.root.findAll(node => node.type === 'Modal' as any).length, 0);
});

async function image(t: TestContext) {
  const f = await start(t, { saved }); const socket = await f.open(windowSource);
  await receive(socket, frame);
  await act(async () => { f.host('View', node => !!node.props.onLayout).props.onLayout({ nativeEvent: { layout: { width: 400 } } }); });
  const at = (locationX: number, locationY: number) => ({ nativeEvent: { locationX, locationY } });
  const settle = () => receive(socket, { type: 'result', requestId: socket.sent.at(-1).requestId, ok: true });
  return { ...f, socket, at, settle, picture: () => f.host('Pressable', node => node.props.accessibilityLabel === 'Shared application window') };
}
test('SCREEN-WINDOW taps and long presses map to the same image position at every zoom', async t => {
  const f = await image(t);
  await act(async () => { f.picture().props.onPress(f.at(200, 150)); });
  assert.deepEqual([f.socket.sent.at(-1).x, f.socket.sent.at(-1).y, f.socket.sent.at(-1).button, f.socket.sent.at(-1).frameId], [0.5, 0.5, 'left', 7]); await f.settle();
  await f.press('Zoom in'); await f.press('Zoom in');
  await act(async () => { f.picture().props.onLongPress(f.at(200, 150)); });
  assert.deepEqual([f.socket.sent.at(-1).x, f.socket.sent.at(-1).y, f.socket.sent.at(-1).button], [0.25, 0.25, 'right']); await f.settle();
  await f.press('Scroll down');
  assert.deepEqual([f.socket.sent.at(-1).type, f.socket.sent.at(-1).x, f.socket.sent.at(-1).deltaY], ['scroll', 0.25, 3]);
});
test('SCREEN-DRAG a drag is sent only in drag mode and is cancelled outside the image', async t => {
  const f = await image(t);
  await f.press('Drag in app');
  const surface = () => f.host('View', node => !!node.props.onResponderGrant);
  const drag = async (...points: [number, number][]) => act(async () => {
    surface().props.onResponderGrant(f.at(...points[0]));
    for (const point of points.slice(1)) surface().props.onResponderMove(f.at(...point));
    surface().props.onResponderRelease(f.at(...points.at(-1)!));
  });
  await drag([40, 30], [900, 30], [80, 60]);
  assert.match(f.screen(), /Drag cancelled outside/); assert.equal(f.socket.sent.some(message => message.type === 'drag'), false);
  await drag([40, 30], ...Array.from({ length: 200 }, (_, index): [number, number] => [40 + index, 30 + index]));
  const sent = f.socket.sent.at(-1);
  assert.equal(sent.type, 'drag'); assert.ok(sent.points.length >= 2 && sent.points.length <= 64); assert.deepEqual(sent.points[0], { x: 0.1, y: 0.1 });
  assert.ok(sent.durationMs >= 100 && sent.durationMs <= 3000);
});
test('SCREEN-WINDOW the Enter switch controls submission', async t => {
  const f = await image(t);
  await act(async () => { f.host('Switch', () => true).props.onValueChange(false); });
  await f.type(COMPOSER, 'draft only'); await f.press('Send ↵');
  assert.equal(f.socket.sent.at(-1).enter, false);
});
