/// <reference types="node" />
import './support/native';
import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import React from 'react';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import App from '../App';
import { sessionKey } from '../src/session';
import { Socket, frame, windowSource } from './support/relay';
import { alerts, backHandlers, display, scheme, shared, storage } from './support/react-native';

const session = { token: 'account-token', expiresAt: 1, user: { id: 'user', email: 'person@example.com' } };
const saved = { server: 'https://relay.example', ...session };
const office = { id: 'device-a', name: 'Office', online: true, lastSeen: 1 };
const terminal = { ...windowSource, id: 'pane', name: 'Claude: refactor', kind: 'terminal' as const };

async function start(t: TestContext, options: { saved?: object; display?: typeof display; locked?: boolean; devices?: object[]; reply?: (path: string, method: string, body: any) => Response | undefined | Promise<Response> } = {}) {
  t.mock.method(console, 'error', () => {});
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const requests: { path: string; body: any; authorization?: string }[] = [], devices = options.devices ?? [office];
  t.mock.method(globalThis, 'fetch', async (url: any, init: any) => {
    const path = String(url);
    const body = init.body && JSON.parse(init.body);
    // Every screen looks the computers up; only other requests are worth asserting on.
    if (!path.endsWith('/devices')) requests.push({ path, body, authorization: init.headers.authorization });
    return options.reply?.(path, init.method, body) ?? (path.endsWith('/devices') ? new Response(JSON.stringify({ devices })) : null) ?? (path.endsWith('/auth/logout') ? new Response(null, { status: 204 })
      : new Response(JSON.stringify(path.endsWith('/me') ? { user: session.user } : session)));
  });
  const previous = (globalThis as any).WebSocket; (globalThis as any).WebSocket = Socket; Socket.all = [];
  storage.items.clear(); storage.locked = !!options.locked; alerts.length = 0; Object.assign(display, options.display ?? { width: 400, height: 800 });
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
  const named = (label: string | RegExp) => (node: ReactTestInstance) => {
    const name = node.props.accessibilityLabel ?? text(node);
    return typeof label === 'string' ? name === label : label.test(name);
  };
  const button = (label: string | RegExp) => host('Pressable', named(label));
  const signOut = async () => { await press('Account'); await press('Sign out'); };
  const offered = (label: string) => view.root.findAll(node => node.type === 'Pressable' as any && named(label)(node)).length > 0;
  const press = async (label: string | RegExp) => {
    const target = button(label);
    assert.ok(!target.props.disabled, `${label} is disabled`);
    await act(async () => { target.props.onPress(); });
  };
  const field = (label: string) => host('TextInput', node => node.props.accessibilityLabel === label);
  const type = (label: string, value: string) => act(async () => { field(label).props.onChangeText(value); });
  const connect = async (...sources: object[]) => connectWith({}, ...sources);
  const connectWith = async (ready: object, ...sources: object[]) => {
    const socket = Socket.all.at(-1)!;
    await act(async () => { socket.open(); socket.message({ type: 'ready', protocolVersion: 1, inputInterval: 0, ...ready }); socket.message({ type: 'sources', sources }); });
    return socket;
  };
  const open = async (source: typeof windowSource | typeof terminal) => {
    const socket = await connect(source);
    await press(new RegExp(source.name));
    await act(async () => { socket.message({ type: 'subscribed', deviceId: source.deviceId, sourceId: source.id }); });
    return socket;
  };
  return { view, signOut, requests, screen, host, button, offered, press, field, type, connect, connectWith, open };
}
const receive = (socket: Socket, message: object) => act(async () => { socket.message(message); });
const COMPOSER = 'Message to terminal', CHAT = 'Message to AI session';

test('SCREEN-SIGNIN signs in, stores the session securely and opens the workspace', async t => {
  const f = await start(t);
  await f.type('Server address', ' https://relay.example/ '); await f.type('Email', 'person@example.com'); await f.type('Password', 'valid-password-123');
  await f.press('Sign in');
  assert.deepEqual(f.requests, [{ path: 'https://relay.example/v1/auth/login', body: { email: 'person@example.com', password: 'valid-password-123' }, authorization: undefined }]);
  assert.equal(JSON.parse(storage.items.get(sessionKey)!).token, 'account-token');
  assert.doesNotMatch(storage.items.get(sessionKey)!, /valid-password/);
  assert.match(f.screen(), /Shared now/);
  const chat = {...terminal, id:'codex', name:'Codex project', kind:'chat'};
  const socket = await f.connect(chat, terminal, windowSource);
  for (const name of ['Codex project, AI conversation on Office, Open the conversation', 'Claude: refactor, Terminal on Office', 'Editor, App window on Office']) assert.ok(f.offered(name), name);
  assert.deepEqual(socket.sent.map(message => message.type), ['auth']);
  assert.doesNotMatch(f.screen(), /remote-code panes|Pair the computer/);
});

test('SCREEN-DISCOVERY connection failures never show the empty-share setup instructions',async t=>{
 const f=await start(t,{saved});
 assert.match(f.screen(),/Looking for what you share/);
 assert.doesNotMatch(f.screen(),/Nothing shared yet/);
 const socket=await f.connect();
 assert.match(f.screen(),/Nothing shared yet/);
 assert.match(f.screen(),/Share a conversation, a terminal or a window from Office/);
 await receive(socket,{type:'sources',sources:[terminal]});
 assert.match(f.screen(),/Claude: refactor/);
 await act(async()=>{socket.remoteClose(1011);});
 assert.match(f.screen(),/Connection lost, reconnecting/);assert.match(f.screen(),/Claude: refactor/,'what was last known stays');
 assert.doesNotMatch(f.screen(),/Nothing shared yet|remote-code panes|Pair the computer/);
});
test('SCREEN-SIGNIN password entry is hidden and insecure servers are refused before sending it', async t => {
  const f = await start(t);
  assert.equal(f.field('Password').props.secureTextEntry, true);
  await f.type('Server address', 'http://relay.example'); await f.type('Password', 'valid-password-123');
  await f.press('Sign in');
  assert.match(f.screen(), /Use an HTTPS server URL/); assert.equal(f.requests.length, 0);
});
test('SCREEN-SIGNIN a rejected login shows the reason and can be retried', async t => {
  const f = await start(t, { reply: () => new Response(JSON.stringify({ message: 'Email or password is incorrect' }), { status: 401 }) });
  await f.type('Server address', 'https://relay.example'); await f.press('Sign in');
  assert.match(f.screen(), /Email or password is incorrect/); assert.equal(f.button('Sign in').props.disabled, false);
});
test('SCREEN-SIGNIN a locked keystore never pretends the session was saved', async t => {
  const f = await start(t); storage.locked = true;
  await f.type('Server address', 'https://relay.example'); await f.press('Sign in');
  assert.match(f.screen(), /Keystore locked/); assert.doesNotMatch(f.screen(), /Shared now/);
});

test('SCREEN-RESTORE a saved session opens directly, including while offline', async t => {
  const f = await start(t, { saved, reply: () => { throw new TypeError('offline'); } });
  assert.match(f.screen(), /Looking for what you share/);
  assert.doesNotMatch(f.screen(), /Nothing shared yet/);
  assert.equal(Socket.all[0].url, 'wss://relay.example/v1/connect');
});
test('SCREEN-RESTORE an expired session returns to sign-in and is erased', async t => {
  const f = await start(t, { saved, reply: () => new Response('{}', { status: 401 }) });
  assert.match(f.screen(), /Your workstation,\nwithin reach/); assert.equal(storage.items.size, 0); assert.equal(Socket.all.length, 0);
});

test('SCREEN-SIGNOUT erases and revokes the session and closes the relay', async t => {
  const f = await start(t, { saved }); const socket = await f.connect();
  await f.signOut();
  assert.match(f.screen(), /Your workstation,\nwithin reach/); assert.equal(storage.items.size, 0); assert.equal(socket.readyState, 3);
  assert.deepEqual(f.requests.at(-1), { path: 'https://relay.example/v1/auth/logout', body: {}, authorization: 'Bearer account-token' });
});
test('SCREEN-SIGNOUT failing completely keeps the account open and says why', async t => {
  const f = await start(t, { saved, reply: path => { if (path.endsWith('/logout')) throw new TypeError('offline'); return new Response(JSON.stringify({ user: session.user })); } });
  storage.locked = true;
  await f.signOut();
  assert.deepEqual(alerts.map(alert => alert[0]), ['Still signed in']); assert.match(f.screen(), /Shared now/);
});

test('SCREEN-SESSIONS lists every shared session with its workstation and access', async t => {
  const f = await start(t, { saved });
  await f.connect(terminal, { ...terminal, id: 'two', name: 'Codex: tests', interactive: false });
  assert.ok(f.offered('Claude: refactor, Terminal on Office')); assert.ok(f.offered('Codex: tests, Terminal on Office, watch only'));
});
test('SCREEN-TERMINAL shows output, sends a follow-up once, and clears only after accepting it', async t => {
  const f = await start(t, { saved }); const socket = await f.open(terminal);
  await receive(socket, { type: 'screen', sourceId: 'pane', text: 'Proceed? (y/n)' });
  assert.match(f.screen(), /Proceed\? \(y\/n\)/);
  assert.equal(f.button('Send').props.disabled, true);
  await f.type(COMPOSER, 'yes\nthen run tests'); await f.press('Send');
  assert.equal(f.field(COMPOSER).props.value, ''); assert.equal(f.button('Send').props.disabled, true);
  const inputs = socket.sent.filter(message => message.type === 'input');
  assert.equal(inputs.length, 1); assert.deepEqual([inputs[0].text, inputs[0].enter], ['yes\nthen run tests', true]);
  await receive(socket, { type: 'result', requestId: inputs[0].requestId, ok: true });
  assert.match(f.screen(), /Sent\./);
});
test('SCREEN-UNDELIVERED a refused message returns to the composer but never replaces newer typing', async t => {
  const f = await start(t, { saved }); const socket = await f.open(terminal);
  for (const [typed, expected] of [['', 'first answer'], ['newer draft', 'newer draft']]) {
    await f.type(COMPOSER, 'first answer'); await f.press('Send');
    if (typed) await f.type(COMPOSER, typed);
    await receive(socket, { type: 'result', requestId: socket.sent.at(-1).requestId, ok: false, error: 'Source is busy' });
    assert.equal(f.field(COMPOSER).props.value, expected); assert.match(f.screen(), /Source is busy/);
  }
});
test('SCREEN-KEYS quick keys reach the session and view-only sessions offer none', async t => {
  const f = await start(t, { saved }); const socket = await f.open(terminal);
  for (const [label, key] of [['Up', 'Up'], ['Enter', 'Enter'], ['Escape', 'Escape'], ['Interrupt', 'C-c']]) {
    await f.press(label); assert.equal(socket.sent.at(-1).key, key);
    await receive(socket, { type: 'result', requestId: socket.sent.at(-1).requestId, ok: true });
  }
  await receive(socket, { type: 'sources', sources: [{ ...terminal, interactive: false }] });
  for (const label of ['Enter', 'Interrupt', 'Send', 'Keys', 'More keys', 'Type live']) assert.equal(f.offered(label), false, label);
  assert.match(f.screen(), /You can watch this but not type in it/);
});
test('SCREEN-BACK returning to the list stops showing the session', async t => {
  const f = await start(t, { saved }); const socket = await f.open(terminal);
  await f.press('Back to shared list');
  await receive(socket, { type: 'screen', sourceId: 'pane', text: 'private output' });
  assert.doesNotMatch(f.screen(), /private output/); assert.match(f.screen(), /Shared now/); assert.match(f.screen(), /Claude: refactor/);
});

test('SCREEN-SHORTCUTS quick and custom combinations are sent and invalid keys are blocked', async t => {
  const f = await start(t, { saved }); const socket = await f.open(windowSource);
  const settle = () => receive(socket, { type: 'result', requestId: socket.sent.at(-1).requestId, ok: true });
  await f.press('Keys'); await f.press('Command palette');
  assert.deepEqual([socket.sent.at(-1).key, socket.sent.at(-1).modifiers], ['P', ['Primary', 'Shift']]); await settle();
  await f.press('More keys');
  await f.type('Shortcut key', '$'); assert.ok(f.offered('Send Ctrl / ⌘ + Shift + P'), 'A key that cannot be sent is not accepted');
  await f.type('Shortcut key', 'Pr'); await f.press('Ctrl / ⌘'); await f.press('Shift'); await f.press('Ctrl'); await f.press('Alt'); await f.press('Send Ctrl + Alt + R');
  assert.deepEqual([socket.sent.at(-1).key, socket.sent.at(-1).modifiers], ['R', ['Control', 'Alt']]);
  assert.equal(f.view.root.findAll(node => node.type === 'Modal' as any).length, 0);
});

test('SCREEN-BACK the phone Back button returns to the list and is released there', async t => {
  const f = await start(t, { saved }); await f.open(terminal);
  assert.equal(backHandlers.length, 1);
  let handled = false; await act(async () => { handled = backHandlers[0](); });
  assert.equal(handled, true); assert.match(f.screen(), /Shared now/); assert.equal(backHandlers.length, 0);
});
test('SCREEN-STATUS an open session says when the connection is lost', async t => {
  const f = await start(t, { saved }); const socket = await f.open(terminal);
  assert.match(f.screen(), /Terminal on OfficeLive/);
  await act(async () => { socket.remoteClose(1011); });
  assert.match(f.screen(), /Connection lost, reconnecting/); assert.match(f.screen(), /OfficeReconnecting/); assert.equal(f.button('Send').props.disabled, true);
});

async function image(t: TestContext, options: { interactive?: boolean; display?: typeof display } = {}) {
  const f = await start(t, { saved, display: options.display }); const socket = await f.open({ ...windowSource, interactive: options.interactive ?? true });
  await receive(socket, frame);
  await act(async () => { f.host('View', node => !!node.props.onLayout).props.onLayout({ nativeEvent: { layout: { width: 400, height: 600 } } }); });
  // The 800 by 600 picture fits as 400 by 300 in the middle; the surface starts 50 points down the page.
  const surface = () => f.host('View', node => !!node.props.onResponderStart).props;
  const at = (...points: [number, number][]) => ({ nativeEvent: { locationX: points[0]?.[0], locationY: points[0]?.[1], pageX: points[0]?.[0], pageY: points[0]?.[1] + 50,
    touches: points.map(([x, y]) => ({ pageX: x, pageY: y + 50 })) } });
  const down = (...points: [number, number][]) => act(async () => { assert.equal(surface().onStartShouldSetResponder(), true); surface().onResponderStart(at(...points)); });
  const move = (...points: [number, number][]) => act(async () => { surface().onResponderMove(at(...points)); });
  const up = () => act(async () => { surface().onResponderRelease(at()); });
  const tap = async (x: number, y: number) => { await down([x, y]); await up(); };
  const settle = () => receive(socket, { type: 'result', requestId: socket.sent.at(-1).requestId, ok: true });
  const picture = () => f.host('View', node => node.props.pointerEvents === 'none').props.style;
  const input = () => socket.sent.filter(message => ['pointer', 'scroll', 'drag'].includes(message.type));
  return { ...f, socket, down, move, up, tap, settle, picture, input };
}
test('SCREEN-WINDOW the whole window is shown and taps map to it at every zoom', async t => {
  const f = await image(t);
  assert.deepEqual([f.picture().left, f.picture().top, f.picture().width, f.picture().height], [0, 150, 400, 300]);
  await f.tap(100, 225);
  assert.deepEqual([f.input().at(-1).x, f.input().at(-1).y, f.input().at(-1).button, f.input().at(-1).frameId], [0.25, 0.25, 'left', 7]); await f.settle();
  await f.press('Zoom in'); await f.press('Zoom in');
  assert.equal(f.picture().width, 900);
  await f.tap(200, 300);
  assert.deepEqual([f.input().at(-1).x, f.input().at(-1).y], [0.5, 0.5]); await f.settle();
  await f.press('Fit window to screen'); assert.equal(f.picture().width, 400);
});
test('SCREEN-WINDOW taps in the empty space around the window do nothing', async t => {
  const f = await image(t); await f.tap(200, 20); assert.equal(f.input().length, 0);
});
test('SCREEN-WINDOW holding still right-clicks once and the release adds no click', async t => {
  const f = await image(t);
  await f.down([200, 300]); await act(async () => { t.mock.timers.tick(500); }); await f.up();
  assert.deepEqual(f.input().map(message => message.button), ['right']);
});
test('SCREEN-SCROLL swiping scrolls the app when the window fits and looks around when zoomed', async t => {
  const f = await image(t);
  await f.down([200, 300]); for (let y = 290; y >= 200; y -= 10) await f.move([200, y]); await f.up();
  while (f.socket.sent.at(-1).type === 'scroll') { const before = f.input().length; await f.settle(); if (f.input().length === before) break; }
  assert.equal(f.input().reduce((total, message) => total + message.deltaY, 0), 4); assert.ok(f.input().every(message => message.type === 'scroll' && message.x === 0.5));
  const sent = f.input().length;
  await f.press('Zoom in'); await f.press('Zoom in'); const before = f.picture().left;
  await f.down([200, 300]); await f.move([230, 300]); await f.move([260, 300]); await f.up();
  assert.equal(f.picture().left, before + 60); assert.equal(f.input().length, sent);
});
test('SCREEN-PINCH two fingers zoom around themselves without touching the app', async t => {
  const f = await image(t);
  await f.down([170, 300]); await f.down([170, 300], [230, 300]);
  for (let step = 1; step <= 6; step++) await f.move([170 - step * 10, 300], [230 + step * 10, 300]);
  await f.move([110, 300]); await f.up();
  assert.equal(f.picture().width, 1200); assert.equal(f.picture().left + 600, 200); assert.equal(f.input().length, 0);
});
test('SCREEN-VIEWONLY a view-only window can be zoomed and panned but never sends input', async t => {
  const f = await image(t, { interactive: false });
  await f.tap(200, 300); await f.down([200, 300]); await f.move([200, 200]); await f.up();
  await f.press('Zoom in'); assert.equal(f.picture().width, 600); assert.equal(f.offered('Drag'), false); assert.equal(f.input().length, 0);
});
test('SCREEN-DRAG a drag is sent only in drag mode and is cancelled outside the window', async t => {
  const f = await image(t);
  await f.press('Drag');
  const drag = async (...points: [number, number][]) => { await f.down(points[0]); for (const point of points.slice(1)) await f.move(point); await f.up(); };
  await drag([40, 180], [390, 20], [80, 210]);
  assert.match(f.screen(), /Drag cancelled outside/); assert.equal(f.input().length, 0);
  await drag([40, 180], ...Array.from({ length: 200 }, (_, index): [number, number] => [40 + index, 180 + index]));
  const sent = f.input().at(-1);
  assert.equal(sent.type, 'drag'); assert.ok(sent.points.length >= 2 && sent.points.length <= 64); assert.deepEqual(sent.points[0], { x: 0.1, y: 0.1 });
  assert.ok(sent.durationMs >= 100 && sent.durationMs <= 3000);
});
test('SCREEN-QUEUE quick taps wait their turn, and a refusal drops the rest and says why', async t => {
  const f = await image(t);
  await f.press('Keys'); await f.tap(200, 300); await f.press('Enter'); await f.press('Escape');
  const sent = () => f.socket.sent.filter(message => message.requestId).map(message => message.key ?? message.type);
  assert.deepEqual(sent(), ['pointer']); await f.settle(); assert.deepEqual(sent(), ['pointer', 'Enter']);
  await receive(f.socket, { type: 'result', requestId: f.socket.sent.at(-1).requestId, ok: false, error: 'The window is behind another window' });
  assert.deepEqual(sent(), ['pointer', 'Enter']); assert.match(f.screen(), /behind another window/);
});
test('SCREEN-UNLOCKED the switch asks the computer, shows its answer and is offered only where supported', async t => {
  const f = await image(t), label = 'Keep computer unlocked';
  assert.equal(f.offered(label), false);
  const sources = (change: object) => receive(f.socket, { type: 'sources', sources: [{ ...windowSource, ...change }] });
  const checked = () => f.button(label).props.accessibilityState.checked;
  await sources({ keepUnlocked: false }); assert.equal(checked(), false);
  for (const [on, notice] of [[true, /Anyone at it can use it/], [false, /can lock itself again/]] as const) {
    await f.press(label);
    const { type, on: asked } = f.socket.sent.at(-1);
    assert.deepEqual([type, asked, checked()], ['keepUnlocked', on, !on], 'Shown only once the computer agreed');
    await sources({ keepUnlocked: on }); await f.settle();
    assert.equal(checked(), on); assert.match(f.screen(), notice);
  }
  await f.press(label);
  await receive(f.socket, { type: 'result', requestId: f.socket.sent.at(-1).requestId, ok: false, error: 'Your computer is already locked. Unlock it there first.' });
  assert.equal(checked(), false); assert.match(f.screen(), /already locked/);
  await sources({ keepUnlocked: true, interactive: false }); assert.equal(f.offered(label), false);
});
test('SCREEN-LANDSCAPE gives the height to the window and keeps keys one tap away', async t => {
  const f = await image(t, { display: { width: 800, height: 360 } });
  assert.equal(f.offered('Escape'), false); await f.press('Keys'); assert.equal(f.offered('Escape'), true);
});
test('SCREEN-WINDOW the Enter switch controls submission', async t => {
  const f = await image(t);
  await f.press('Press Enter after typing');
  await f.type('Text for application', 'draft only'); await f.press('Send');
  assert.equal(f.socket.sent.at(-1).enter, false);
});

test('SCREEN-AI shows a conversation and sends a complete follow-up directly', async t => {
  const f = await start(t, { saved });
  const source = { ...terminal, id: 'ai-session', name: 'Codex conversation', kind: 'chat' };
  const socket = await f.connect(source);
  await f.press(/^Codex conversation/);
  await receive(socket, { type: 'subscribed', deviceId: source.deviceId, sourceId: source.id });
  await receive(socket, { type: 'screen', sourceId: source.id, text: 'Codex\nOriginal response' });
  assert.match(f.screen(), /Original response/);
    assert.equal(f.offered('Keys'), false);
  await f.type(CHAT, 'Continue the task');
  await f.press('Send');
  assert.deepEqual(socket.sent.at(-1), { type: 'input', requestId: socket.sent.at(-1).requestId, text: 'Continue the task', enter: true });
});

test('SCREEN-AI-WORKSPACE creates Claude and Codex conversations directly on the phone',async t=>{
 const f=await start(t,{saved});
 const workspace={...terminal,id:'workspace',name:'AI workspace · project',kind:'chat',aiWorkspace:true};
 const sources:any[]=[workspace];const socket=await f.connect(workspace);
 await f.press(/^project, AI workspace/);
 const showWorkspace=async()=>{
  await receive(socket,{type:'subscribed',deviceId:workspace.deviceId,sourceId:workspace.id});
  await receive(socket,{type:'screen',sourceId:workspace.id,text:'Choose a conversation',sessions:[{provider:'claude',id:'previous',name:'Previous Claude task'}]});
 };
 await showWorkspace();assert.match(f.screen(),/Previous Claude task/);
 for(const provider of ['claude','codex']){
  const label=provider==='claude'?'Claude Code':'Codex';
  await f.press('New '+label);const request=socket.sent.at(-1);
  assert.equal(request.text,'/new '+provider);
  const child={...terminal,id:provider+'-new',kind:'chat',name:label+' conversation',workspaceId:workspace.id,provider};sources.push(child);
  await receive(socket,{type:'sources',sources});
  await receive(socket,{type:'result',requestId:request.requestId,ok:true,openedSourceId:child.id});
  assert.deepEqual(socket.sent.at(-1),{type:'subscribe',deviceId:child.deviceId,sourceId:child.id,changes:true});
  await receive(socket,{type:'subscribed',deviceId:child.deviceId,sourceId:child.id});
  await receive(socket,{type:'screen',sourceId:child.id,text:'Ready '+label});
  await f.type(CHAT,'Hello '+label);await f.press('Send');
  assert.equal(socket.sent.at(-1).text,'Hello '+label);
  await receive(socket,{type:'result',requestId:socket.sent.at(-1).requestId,ok:true});
  await f.press('Back to shared list');await f.press(/^project, AI workspace/);await showWorkspace();
 }
 await f.press('Previous Claude taskClaude Code');
 assert.equal(socket.sent.at(-1).text,'/open claude previous');
});

test('SCREEN-AI-ELSEWHERE a conversation open in VS Code is marked, followed, and answered only after it is closed there', async t => {
  const f = await start(t, { saved });
  const workspace = { ...terminal, id: 'workspace', name: 'AI workspace · project', kind: 'chat', aiWorkspace: true };
  const child = { ...workspace, id: 'live', name: 'Claude Code · Weekly planning', aiWorkspace: false, workspaceId: 'workspace', provider: 'claude', sessionId: 's1', status: 'working', openIn: 'VS Code' };
  const socket = await f.connect(workspace); await f.press(/^project, AI workspace/);
  await receive(socket, { type: 'subscribed', deviceId: workspace.deviceId, sourceId: 'workspace' });
  await receive(socket, { type: 'screen', sourceId: 'workspace', text: 'Choose', sessions: [{ provider: 'claude', id: 's1', name: 'Weekly planning', status: 'working', openIn: 'VS Code' }, { provider: 'codex', id: 's2', name: 'Paused task', status: 'ready', openIn: 'a terminal' }] });
  assert.match(f.screen(), /Claude Code · Working in VS Code/); assert.match(f.screen(), /Codex · Open in a terminal/);
  await f.press(/^Weekly planning/); const request = socket.sent.at(-1); assert.equal(request.text, '/open claude s1');
  await receive(socket, { type: 'sources', sources: [workspace, child] }); await receive(socket, { type: 'result', requestId: request.requestId, ok: true, openedSourceId: 'live' });
  await receive(socket, { type: 'subscribed', deviceId: child.deviceId, sourceId: 'live' });
  await receive(socket, { type: 'screen', sourceId: 'live', text: 'Monday is full', messages: [{ who: 'assistant', text: 'Monday is full' }] });
  assert.match(f.screen(), /Monday is full/); assert.match(f.screen(), /This is open in VS Code on /); assert.equal(f.offered('Send'), false); assert.equal(f.offered('Stop'), false);
  await receive(socket, { type: 'sources', sources: [workspace, { ...child, status: 'ready', openIn: undefined }] });
  assert.doesNotMatch(f.screen(), /This is open in VS Code/); await f.type(CHAT, 'And Tuesday?'); await f.press('Send'); assert.equal(socket.sent.at(-1).text, 'And Tuesday?');
});

test('SCREEN-SIGNIN an account can be created on the phone', async t => {
  const f = await start(t);
  await f.press('Create an account'); assert.match(f.screen(), /no password reset yet/);
  await f.type('Server address', 'https://relay.example'); await f.type('Email', 'person@example.com'); await f.type('Password', 'short'); await f.press('Create account');
  assert.match(f.screen(), /at least 12 characters for the password/); assert.equal(f.requests.length, 0);
  await f.type('Password', 'valid-password-123'); await f.press('Create account');
  assert.equal(f.requests[0].path, 'https://relay.example/v1/auth/register'); assert.match(f.screen(), /Shared now/);
});
test('SCREEN-THEME follows the phone, with no switch and nothing stored', async t => {
  t.after(() => { scheme.value = 'light'; });
  const colour = (f: Awaited<ReturnType<typeof start>>) => f.host('Text', node => node.children[0] === 'Shared now').props.style.color;
  const f = await start(t, { saved }); const light = colour(f);
  await act(async () => { scheme.value = 'dark'; f.view.update(React.createElement(App)); });
  assert.notEqual(colour(f), light); assert.deepEqual([...storage.items.keys()], [sessionKey]); assert.equal(f.offered('Dark'), false);
});

const modern = { features: ['devices', 'preview', 'respond'] };
const chat = { ...terminal, id: 'talk', name: 'Claude Code · Fix checkout', kind: 'chat' as const, provider: 'claude', status: 'working' };
const approval = { id: 'w1', kind: 'approval', title: 'Run this command?', detail: 'npm run db:migrate' };
test('SCREEN-WAITING a permission is given from the first screen and a failure says why', async t => {
  const f = await start(t, { saved }); const socket = await f.connectWith(modern, { ...chat, waiting: [approval] });
  assert.match(f.screen(), /One thing is waiting for you/); assert.match(f.screen(), /Claude Code in Fix checkout, on Office/); assert.match(f.screen(), /npm run db:migrate/);
  assert.ok(f.offered('Home, 1 waiting'));
  await f.press('Approve');
  const sent = socket.sent.at(-1);
  assert.deepEqual(sent, { type: 'respond', requestId: sent.requestId, deviceId: 'device-a', sourceId: 'talk', waitingId: 'w1', reply: 'approve' });
  assert.equal(f.button('Decline').props.disabled, true, 'One answer at a time');
  await receive(socket, { type: 'result', requestId: sent.requestId, ok: false, error: 'This was already answered.' });
  assert.match(f.screen(), /already answered/); await f.press('Decline'); assert.equal(socket.sent.at(-1).reply, 'decline');
  await receive(socket, { type: 'sources', sources: [chat] }); assert.match(f.screen(), /Nothing is waiting for you/);
});
test('SCREEN-WAITING questions take one tap, several answers, or your own words', async t => {
  const f = await start(t, { saved });
  const ask = (...questions: object[]) => ({ ...chat, waiting: [{ id: 'q', kind: 'question', title: 'A question', questions }] });
  const socket = await f.connectWith(modern, ask({ id: 'a', question: 'Which first?', options: ['In stock', 'Newest'] }));
  await f.press('Newest'); assert.deepEqual(socket.sent.at(-1).reply, { a: ['Newest'] });
  await receive(socket, { type: 'sources', sources: [chat] });
  await receive(socket, { type: 'sources', sources: [ask({ id: 'a', question: 'Which ones?', options: ['Web', 'Phone', 'Both'], many: true }, { id: 'b', question: 'Why?', options: [] })] });
  assert.equal(f.button('Send answer').props.disabled, true);
  await f.press('Web'); await f.press('Phone'); await f.type('Your answer to: Why?', ' Because '); await f.press('Send answer');
  assert.deepEqual(socket.sent.at(-1).reply, { a: ['Web', 'Phone'], b: ['Because'] });
});
test('SCREEN-WAITING choices show what they mean and their code, and each question takes your own words', async t => {
  const f = await start(t, { saved });
  const socket = await f.connectWith(modern, { ...chat, waiting: [{ id: 'q', kind: 'question', title: 'Which?', questions: [
    { id: 'a', question: 'Which… (shortened)', full: 'Which version stays under 30 seconds?', options: ['Version A', 'Version B'], about: [{ text: 'Uses max' }, { text: 'Uses min', preview: 'Math.min(30_000, wait)' }] },
    { id: 'b', question: 'When?', options: ['Now', 'Later'] }] }] });
  assert.match(f.screen(), /stays under 30 seconds/); assert.match(f.screen(), /Uses max/); assert.match(f.screen(), /Math\.min\(30_000, wait\)/);
  await f.press('Version B'); await f.press('Write my own answer to: When?'); await f.type('Your answer to: When?', 'Friday'); await f.press('Send answer');
  assert.deepEqual(socket.sent.at(-1).reply, { a: ['Version B'], b: ['Friday'] });
});
test('SCREEN-WAITING something shared to watch only cannot be answered', async t => {
  const f = await start(t, { saved }); await f.connectWith(modern, { ...chat, interactive: false, waiting: [approval] });
  assert.equal(f.button('Approve').props.disabled, true); assert.match(f.screen(), /answer it on the computer/);
});
test('SCREEN-PREVIEW cards show what is on each terminal and window, and older servers are never asked', async t => {
  const f = await start(t, { saved }); const socket = await f.connectWith(modern, terminal, windowSource);
  assert.deepEqual(socket.sent.slice(1).map(message => [message.type, message.sourceId]), [['watch', undefined], ['preview', 'pane'], ['preview', 'source']]);
  await receive(socket, { type: 'preview', deviceId: 'device-a', sourceId: 'pane', text: 'Listening on 4000' });
  await receive(socket, { type: 'preview', deviceId: 'device-a', sourceId: 'source', jpeg: frame.jpeg });
  assert.match(f.screen(), /Listening on 4000/); assert.equal(f.view.root.findAll(node => node.type === 'Image' as any).length, 1);
});
test('SCREEN-CONVERSATION shows messages, steps with their details, and stops the assistant', async t => {
  const f = await start(t, { saved }); const socket = await f.connectWith(modern, chat);
  await f.press(/^Fix checkout/);
  await receive(socket, { type: 'subscribed', deviceId: 'device-a', sourceId: 'talk' });
  await receive(socket, { type: 'screen', sourceId: 'talk', text: 'plain', messages: [{ who: 'you', text: 'Fix it' }, { who: 'step', text: 'Edited total.ts', detail: '- old\n+ new' }, { who: 'assistant', text: '**Done.** See `total.ts`.' }] });
  assert.match(f.screen(), /Fix itEdited total\.tsDone\. See total\.ts\./); assert.doesNotMatch(f.screen(), /plain|\+ new/);
  await f.press('Edited total.ts'); assert.match(f.screen(), /- old\n\+ new/);
  await f.press('Stop'); assert.equal(socket.sent.at(-1).text, '/stop');
});
test('SCREEN-LIVE typing live sends only what changed, with Backspace and Enter', async t => {
  const f = await start(t, { saved }); const socket = await f.open(terminal);
  const settle = () => receive(socket, { type: 'result', requestId: socket.sent.at(-1).requestId, ok: true });
  await f.press('Type live');
  await f.type('Type live', 'gti'); assert.deepEqual([socket.sent.at(-1).text, socket.sent.at(-1).enter], ['gti', false]); await settle();
  await f.type('Type live', 'gt'); assert.equal(socket.sent.at(-1).key, 'Backspace'); await settle();
  await act(async () => { f.field('Type live').props.onSubmitEditing(); }); assert.equal(socket.sent.at(-1).key, 'Enter'); assert.equal(f.field('Type live').props.value, ''); await settle();
  await act(async () => { f.field('Type live').props.onKeyPress({ nativeEvent: { key: 'Backspace' } }); }); assert.equal(socket.sent.at(-1).key, 'Backspace');
});
test('SCREEN-DRAFT unsent text is still there after looking at something else', async t => {
  const f = await start(t, { saved }); const other = { ...terminal, id: 'two', name: 'Other terminal' };
  await f.connect(terminal, other);
  await f.press(/^Claude: refactor/); await receive(Socket.all[0], { type: 'subscribed', deviceId: 'device-a', sourceId: 'pane' }); await f.type(COMPOSER, 'half a thought');
  await f.press('Back to shared list'); await f.press(/^Other terminal/); assert.equal(f.field(COMPOSER).props.value, '');
  await f.press('Back to shared list'); await f.press(/^Claude: refactor/); assert.equal(f.field(COMPOSER).props.value, 'half a thought');
});
test('SCREEN-LOOK looking around a window never reaches the app', async t => {
  const f = await image(t); await f.press('Look around');
  await f.tap(200, 300); await f.down([200, 300]); await f.move([200, 200]); await act(async () => { t.mock.timers.tick(600); }); await f.up();
  assert.equal(f.input().length, 0); assert.match(f.screen(), /Nothing reaches the window/);
});

test('SCREEN-COMPUTERS shows who is online, and renames and disconnects', async t => {
  const devices = [office, { id: 'device-b', name: 'Living room', online: false, lastSeen: Date.now() - 2 * 3600_000 }], calls: any[] = [];
  const f = await start(t, { saved, devices, reply: (path, method, body) => {
    if (!/devices\/./.test(path)) return undefined;
    calls.push([method, path.split('/v1')[1], body]);
    if (method === 'PATCH') devices[1].name = body.name; else devices.pop();
    return new Response(null, { status: 204 });
  } });
  const socket = await f.connectWith(modern, terminal); await receive(socket, { type: 'devices', devices });
  await f.press('Computers'); assert.match(f.screen(), /OfficeOnline\. Sharing 1 thing/); assert.match(f.screen(), /Living roomLast online 2 hours ago/);
  await f.press('Rename Living room'); await f.type('Computer name', ' TV '); await f.press('Save');
  assert.deepEqual(calls, [['PATCH', '/devices/device-b', { name: 'TV' }]]); assert.match(f.screen(), /Renamed to TV\./);
  await f.press('Disconnect TV'); assert.match(f.screen(), /needs a new code/); await f.press('Keep it'); assert.equal(calls.length, 1);
  await f.press('Disconnect TV'); await f.press('Disconnect'); assert.deepEqual(calls[1].slice(0, 2), ['DELETE', '/devices/device-b']); assert.doesNotMatch(f.screen(), /TVLast/);
  await receive(socket, { type: 'devices', devices: [{ ...office, online: false, lastSeen: Date.now() }] }); assert.match(f.screen(), /OfficeLast online just now/);
});
test('SCREEN-CONNECT a first computer is connected and named on the phone', async t => {
  const devices: object[] = []; let refuse = true;
  const f = await start(t, { saved, devices, reply: (path, _method, body) => {
    if (!path.endsWith('/pairings/approve')) return undefined;
    if (refuse) return new Response(JSON.stringify({ message: 'That code has expired. Ask for a new one.' }), { status: 404 });
    const device = { id: 'device-a', name: body.name, online: false, lastSeen: null }; devices.push(device); return new Response(JSON.stringify({ device }));
  } });
  await f.connect();
  assert.match(f.screen(), /Connect your computer/); assert.match(f.screen(), /remote-code pair --server https:\/\/relay\.example/); assert.match(f.screen(), /do not need tmux/);
  await f.press('Send me these commands'); assert.match(shared.at(-1)!, /npm link\nremote-code pair/);
  await f.type('Code from your computer', 'ab-12'); assert.equal(f.field('Code from your computer').props.value, 'AB12'); await f.press('Connect computer'); assert.match(f.screen(), /too short/);
  await f.type('Code from your computer', '7f3a9c04e2'); await f.type('Name this computer', 'Studio'); await f.press('Connect computer'); assert.match(f.screen(), /has expired/);
  refuse = false; await f.press('Connect computer');
  assert.deepEqual(f.requests.at(-1)!.body, { code: '7F3A9C04E2', name: 'Studio' }); assert.match(f.screen(), /Connected Studio\./); assert.match(f.screen(), /StudioHas not connected yet/);
});
test('SCREEN-SHARE explains each kind, and whether it can be controlled', async t => {
  const f = await start(t, { saved }); await f.connect();
  const pick = (name: string) => f.press(new RegExp('^' + name));
  await f.press('Share'); assert.match(f.screen(), /Remote Code: Share All AI Workspaces/);
  await pick('Terminal'); assert.match(f.screen(), /--pane %0 --interactive/); await f.press('Watch only'); assert.match(f.screen(), /--pane %0(?! --interactive)/);
  await pick('App window'); assert.match(f.screen(), /portal:window/); await f.press('Close'); assert.doesNotMatch(f.screen(), /portal:window/);
});

test('SCREEN-SETTINGS permissions, model and reasoning are changed from the conversation', async t => {
  const f = await start(t, { saved });
  const settings = [{ id: 'permissions', value: 'default', options: [{ value: 'default', label: 'Ask first', about: 'Asks first.' }, { value: 'auto', label: 'Auto', about: 'Works without asking.' }] },
    { id: 'effort', options: [{ value: 'low', label: 'Low' }, { value: 'high', label: 'High' }] }];
  const chat = { ...terminal, id: 'chat', name: 'Codex · Task', kind: 'chat', provider: 'codex', status: 'ready', settings };
  const socket = await f.connect(chat); await f.press(/Task/);
  assert.equal(f.offered('Permissions: Ask first'), false, 'Nothing can be changed before the conversation is open');
  await receive(socket, { type: 'subscribed', deviceId: chat.deviceId, sourceId: chat.id });
  const sent = () => socket.sent.filter(message => message.type === 'input');
  await f.press('Permissions: Ask first'); assert.match(f.screen(), /Used from its next response\. Office remembers this for the project\./);
  await f.press('Ask first'); assert.equal(sent().length, 0);
  await f.press('Permissions: Ask first'); await f.press('Auto'); assert.deepEqual(sent().map(({ text, enter }) => ({ text, enter })), [{ text: '/set permissions auto', enter: true }]);
  assert.equal(f.offered('Auto'), false, 'The sheet closes');
  await receive(socket, { type: 'result', requestId: sent()[0].requestId, ok: true }); assert.match(f.screen(), /Permissions: Auto, from its next response\./);
  await receive(socket, { type: 'sources', sources: [{ ...chat, settings: [{ ...settings[0], value: 'auto' }, settings[1]] }] }); assert.ok(f.offered('Permissions: Auto'));
  await f.press('Reasoning: set on the computer'); await f.press('High'); assert.equal(sent()[1].text, '/set effort high');
  await receive(socket, { type: 'result', requestId: sent()[1].requestId, ok: false, error: 'Codex does not offer that.' }); assert.match(f.screen(), /Codex does not offer that/);
  await receive(socket, { type: 'sources', sources: [{ ...chat, settings: undefined }] }); assert.equal(f.offered('Permissions: Auto'), false);
});

test('SCREEN-AI-WORKSPACES groups saved and attached conversations by project, not just computer', async t => {
  const f = await start(t, { saved });
  const manager = (id: string, name: string) => ({ ...terminal, id, name: 'AI workspace · ' + name, kind: 'chat', aiWorkspace: true });
  const kenkeputa = manager('kenkeputa', 'Kenkeputa'), xeta = manager('xeta', 'Xeta Digital'), zuimi = manager('zuimi', 'Zuimi');
  const child = (id: string, name: string, workspaceId: string) => ({ ...terminal, id, name, kind: 'chat', workspaceId, provider: 'codex', sessionId: 'same-id', status: 'ready' });
  const socket = await f.connect(kenkeputa, xeta, zuimi, child('ken-task', 'Kenkeputa live task', kenkeputa.id), child('xeta-task', 'Xeta live task', xeta.id));
  assert.ok(f.offered('Kenkeputa, AI workspace on Office, 1 open conversation'));
  assert.ok(f.offered('Xeta Digital, AI workspace on Office, 1 open conversation'));
  assert.ok(f.offered('Zuimi, AI workspace on Office, Start or continue a conversation'));
  assert.doesNotMatch(f.screen(), /Kenkeputa live task|Xeta live task/);
  const open = async (name: string, workspace: typeof kenkeputa, title: string) => {
    await f.press(new RegExp('^' + name + ', AI workspace'));
    await receive(socket, { type: 'subscribed', deviceId: workspace.deviceId, sourceId: workspace.id });
    await receive(socket, { type: 'screen', sourceId: workspace.id, text: 'Choose', sessions: [{ provider: 'codex', id: 'saved-id', name: title }] });
  };
  await open('Kenkeputa', kenkeputa, 'Kenkeputa saved task');
  assert.match(f.screen(), /Kenkeputa saved task/); assert.doesNotMatch(f.screen(), /Xeta live task|Xeta saved task/);
  await f.press(/^Kenkeputa live task/);
  assert.deepEqual(socket.sent.at(-1), { type: 'subscribe', deviceId: kenkeputa.deviceId, sourceId: 'ken-task', changes: true });
  await f.press('Back to shared list'); await open('Xeta Digital', xeta, 'Xeta saved task');
  assert.match(f.screen(), /Xeta saved task/); assert.doesNotMatch(f.screen(), /Kenkeputa live task|Kenkeputa saved task/);
  await f.press(/^Xeta live task/);
  assert.deepEqual(socket.sent.at(-1), { type: 'subscribe', deviceId: xeta.deviceId, sourceId: 'xeta-task', changes: true });
});
