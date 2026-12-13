import './support/native';
import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { serverOrigin } from '../src/api';
import { useRelay } from '../src/useRelay';
import { Socket } from './support/relay';

for (const [entered, expected] of [
  ['https://relay.example', 'wss://relay.example/v1/connect'],
  [' https://RELAY.example/ ', 'wss://relay.example/v1/connect'],
  ['https://relay.example:8443', 'wss://relay.example:8443/v1/connect'],
  ['https://http.example', 'wss://http.example/v1/connect'],
  ['http://127.0.0.1:3001', 'ws://127.0.0.1:3001/v1/connect'],
  ['http://10.0.2.2:3001/', 'ws://10.0.2.2:3001/v1/connect'],
]) test(`RELAY connects to ${expected} as text for ${entered.trim()}`, async t => {
  t.mock.method(console, 'error', () => {});
  t.mock.timers.enable({ apis: ['setTimeout'] });
  Object.assign(globalThis, { __DEV__: true });
  const previous = globalThis.WebSocket;
  Object.assign(globalThis, { WebSocket: Socket }); Socket.all = [];
  const server = serverOrigin(entered);
  function Harness() { useRelay(server, 'account-token'); return null; }
  let view!: ReactTestRenderer;
  t.after(async () => { await act(async () => view?.unmount()); Object.assign(globalThis, { WebSocket: previous }); });
  await act(async () => { view = create(React.createElement(Harness)); });
  assert.deepEqual(Socket.all.map(socket => socket.url), [expected]);
});
