import {readRelayMessage} from './relayMessages';
import type { Point } from './viewport';
import { useEffect, useRef, useState } from 'react';

export type WindowFrame = { sourceId: string; frameId: number; width: number; height: number; jpeg: string };

export type SharedSource = { id: string; deviceId: string; deviceName: string; name: string;
  kind: 'terminal' | 'window'; interactive: boolean;
  // Absent when the computer does not offer to stay unlocked.
  keepUnlocked?: boolean };

let requestCounter = 0;

// Keeps typing, clicks and scrolling in order while the previous action is still being delivered.
type Live = { type: 'input'; text: string; enter: false } | { type: 'key'; key: string; modifiers: string[] }
  | { type: 'pointer'; frameId: number; x: number; y: number; button: 'left' | 'right' }
  | { type: 'scroll'; frameId: number; x: number; y: number; deltaX: number; deltaY: number }
  | { type: 'keepUnlocked'; on: boolean };
type Action = Live | { type: 'input'; text: string; enter: boolean }
  | { type: 'drag'; frameId: number; points: Point[]; durationMs: number; button: 'left' };
type WindowTarget = { action: Action; point: Point };

export function useRelay(server: string, token: string) {
  const [sources, setSources] = useState<SharedSource[]>([]);
  const [selected, setSelected] = useState<SharedSource | null>(null);
  const [text, setText] = useState('');
  const [frame, setFrame] = useState<WindowFrame | null>(null);
  const [status, setStatus] = useState('Connecting…');
  const [ready, setReady] = useState(false);
  const [pending, setPending] = useState(false);
  const [windowTarget, setWindowTarget] = useState<Point | null>(null);
  const [notice, setNoticeText] = useState('');
  const [failed, setFailed] = useState(false);
  function setNotice(text: string, failed = false) { setNoticeText(text); setFailed(failed); }
  const socket = useRef<WebSocket | null>(null);
  const selection = useRef<SharedSource | null>(null);
  const subscribed = useRef(false);
  const inFlight = useRef<{ requestId: string; action: Action } | null>(null);
  const requestedTarget = useRef<WindowTarget | null>(null);
  // Text whose delivery failed or is unknown, returned to the composer but never resent automatically.
  const [undelivered, setUndelivered] = useState<{ text: string } | null>(null);
  const inFlightText = useRef<string | null>(null);
  const queue = useRef<Live[]>([]);
  const done = useRef('');
  // The relay disconnects peers that send too often, so fast typing is joined instead.
  const pace = useRef<{ interval: number; last: number; timer?: ReturnType<typeof setTimeout> }>({ interval: 200, last: 0 });
  function returnText() { if (inFlightText.current !== null) setUndelivered({ text: inFlightText.current }); }
  function selectWindowPoint(target: WindowTarget | null) {
    requestedTarget.current = target;
    setWindowTarget(null);
  }
  function resetDelivery() {
    selectWindowPoint(null);
    subscribed.current = false; inFlight.current = null; inFlightText.current = null; queue.current = [];
    clearTimeout(pace.current.timer); pace.current.timer = undefined;
    setReady(false); setPending(false);
  }
  useEffect(() => {
    resetDelivery(); setUndelivered(null); selection.current = null; setSelected(null); setSources([]); setText(''); setFrame(null);
    setStatus('Connecting…');
    let stopped = false;
    let retry: ReturnType<typeof setTimeout>;
    let handshake: ReturnType<typeof setTimeout>;
    let heartbeat: ReturnType<typeof setInterval>;
    function connect() {
      // React Native needs a string here; unlike a browser it rejects a URL object.
      const ws = new WebSocket(`${server.replace(/^http/, 'ws')}/v1/connect`);
      socket.current = ws;
      const current = () => !stopped && socket.current === ws;
      let awaitingPong = false;
      // A phone that changed networks or slept keeps a socket that looks open but is
      // dead, and its close event can take minutes. Replace it without waiting.
      const abandon = () => { lost(1006); ws.close(); };
      handshake = setTimeout(abandon, 20_000);
      ws.onopen = () => { if (current()) ws.send(JSON.stringify({ type: 'auth', role: 'client', token })); };
      ws.onmessage = event => {
        if (!current()) return;
        awaitingPong = false;
        let message;
        try { message = readRelayMessage(event.data); } catch { ws.close(4002, 'Invalid relay message'); return; }
        if (message.type === 'ready') {
          setStatus('Connected');
          pace.current.interval = message.inputInterval ?? 200;
          clearTimeout(handshake); clearInterval(heartbeat);
          if (message.heartbeat) heartbeat = setInterval(() => {
            if (awaitingPong) { abandon(); return; }
            awaitingPong = true;
            ws.send(JSON.stringify({ type: 'ping' }));
          }, 15_000);
        }
        if (message.type === 'sources') {
          setSources(message.sources);
          const current = selection.current;
          const updated: SharedSource | undefined = message.sources.find((source: SharedSource) => source.id === current?.id && source.deviceId === current?.deviceId);
          if (updated) {
            if (updated.kind !== current?.kind) { resetDelivery(); setText(''); setFrame(null); }
            if (!updated.interactive) selectWindowPoint(null);
            selection.current = updated;
            setSelected(updated);
            if (!subscribed.current) ws.send(JSON.stringify({ type: 'subscribe', deviceId: updated.deviceId, sourceId: updated.id }));
          } else if (current) { resetDelivery(); setSelected(null); selection.current = null; setText(''); setFrame(null); }
        }
        if (message.type === 'subscribed' && message.deviceId === selection.current?.deviceId
          && message.sourceId === selection.current?.id) { subscribed.current = true; setReady(true); }
        if (message.type === 'frame' && subscribed.current && selection.current?.kind === 'window' && message.sourceId === selection.current?.id) setFrame(message);
        if (message.type === 'screen' && subscribed.current && selection.current?.kind === 'terminal' && message.sourceId === selection.current?.id) setText(message.text);
        if (message.type === 'source.closed') { resetDelivery(); setText(''); setFrame(null); setNotice('The shared source closed.', true); }
        const delivery = inFlight.current;
        if (message.type === 'result' && message.requestId === delivery?.requestId) {
          const { action } = delivery;
          const target = requestedTarget.current;
          if (message.ok && target?.action === action) setWindowTarget(target.point);
          if (!message.ok && action.type !== 'keepUnlocked') selectWindowPoint(null);
          if (!message.ok) returnText();
          const typed = inFlightText.current !== null;
          inFlight.current = null; inFlightText.current = null; setPending(false);
          if (message.ok) setNotice(typed ? 'Sent.' : done.current);
          else {
            // Later keystrokes were aimed at the same place, so they must not land somewhere else.
            queue.current = [];
            setNotice(message.error || 'Input delivery failed. Check the shared source before trying again.', true);
          }
          pump();
        }
      };
      function lost(code: number) {
        if (!current()) return;
        clearTimeout(handshake); clearInterval(heartbeat); socket.current = null;
        returnText(); resetDelivery(); setSources([]); setFrame(null); setText('');
        setNotice('Connection lost. Check the shared source before resending any pending input.', true);
        setStatus(code === 1008 ? 'Sign in again to reconnect' : (code === 1002 || code === 4002) ? 'Relay protocol error · reload to reconnect' : 'Disconnected · reconnecting…');
        if (code !== 1008 && code !== 1002 && code !== 4002) retry = setTimeout(connect, 3000);
      }
      ws.onclose = event => lost(event.code);
      ws.onerror = () => ws.close();
    }
    connect();
    return () => { stopped = true; clearTimeout(retry); clearTimeout(handshake); clearInterval(heartbeat); socket.current?.close(); };
  }, [server, token]);
  function select(source: SharedSource) {
    if (socket.current?.readyState !== WebSocket.OPEN) { setNotice('Wait for the connection before selecting a source.', true); return; }
    resetDelivery(); selection.current = source; setSelected(source); setText(''); setFrame(null); setNotice('');
    socket.current?.send(JSON.stringify({ type: 'subscribe', deviceId: source.deviceId, sourceId: source.id }));
  }
  function deliver(payload: Action) {
    if (!subscribed.current || !selection.current?.interactive || inFlight.current !== null || socket.current?.readyState !== WebSocket.OPEN) return false;
    const requestId = `${Date.now()}-${++requestCounter}`; inFlight.current = { requestId, action: payload };
    done.current = payload.type !== 'keepUnlocked' ? '' : payload.on ? 'Your computer stays unlocked while this window is shared. Anyone at it can use it.' : 'Your computer can lock itself again.';
    setPending(true);
    socket.current.send(JSON.stringify({ ...payload, requestId }));
    return true;
  }
  function pump() {
    if (!queue.current.length || inFlight.current !== null || pace.current.timer) return;
    const wait = pace.current.last + pace.current.interval - Date.now();
    if (wait > 0) { pace.current.timer = setTimeout(() => { pace.current.timer = undefined; pump(); }, wait); return; }
    if (deliver(queue.current[0])) { queue.current.shift(); pace.current.last = Date.now(); }
  }
  function live(action: Live, repeated = false) {
    if (!subscribed.current || !selection.current?.interactive) return false;
    const waiting = queue.current, last = waiting.at(-1);
    if (action.type === 'input' && last?.type === 'input' && last.text.length + action.text.length <= 8000) last.text += action.text;
    else if (action.type === 'scroll' && last?.type === 'scroll') {
      const limit = (value: number) => Math.max(-20, Math.min(20, value));
      Object.assign(last, action, { deltaX: limit(last.deltaX + action.deltaX), deltaY: limit(last.deltaY + action.deltaY) });
      if (!last.deltaX && !last.deltaY) waiting.pop();
    } else if (waiting.length >= (repeated ? 3 : 200)) return false; // A held key must not keep going after release.
    else waiting.push(action);
    pump();
    return true;
  }
  const input = (text: string, enter = true) => {
    if (selection.current?.kind === 'window' && !windowTarget) return false;
    if (queue.current.length || !deliver({ type: 'input', text, enter })) return false; // Never overtake waiting keystrokes.
    inFlightText.current = text;
    return true;
  };
  const type = (text: string) => live({ type: 'input', text, enter: false });
  const pressKey = (key: string, modifiers: string[] = [], repeated = false) => live({ type: 'key', key, modifiers }, repeated);
  const keepUnlocked = (on: boolean) => live({ type: 'keepUnlocked', on });
  const pointer = (x: number, y: number, button: 'left' | 'right' = 'left') => {
    if (!frame || selected?.kind !== 'window') return false;
    if (![x, y].every(value => Number.isFinite(value) && value >= 0 && value <= 1)) return false;
    const action = { type: 'pointer', frameId: frame.frameId, x, y, button } as const;
    if (!live(action)) return false;
    selectWindowPoint(button === 'left' ? { action, point: { x, y } } : null);
    return true;
  };
  const scroll = (x: number, y: number, deltaX: number, deltaY: number) => {
    if (!frame || selected?.kind !== 'window') return false;
    if (!live({ type: 'scroll', frameId: frame.frameId, x, y, deltaX, deltaY })) return false;
    selectWindowPoint(null);
    return true;
  };
  const drag = (points: { x: number; y: number }[], durationMs: number, frameId = frame?.frameId) => {
    if (!frame || selected?.kind !== 'window' || frameId === undefined || queue.current.length) return false;
    const action = { type: 'drag', frameId, points, durationMs, button: 'left' } as const;
    const point = points.at(-1);
    if (!point || !deliver(action)) return false;
    selectWindowPoint({ action, point });
    return true;
  };
  function clear() { resetDelivery(); selection.current = null; setSelected(null); setText(''); setFrame(null); setNotice(''); }
  const interactive = ready && !!selected?.interactive;
  return { windowTarget, keepUnlocked, scroll, drag, frame, pointer, pressKey, type, clear, sources, selected, interactive, text, status, ready, pending, notice, failed, select, input, undelivered };
}
