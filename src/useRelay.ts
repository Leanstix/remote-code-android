import {readRelayMessage} from './relayMessages';
import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

export type WindowFrame = { sourceId: string; frameId: number; width: number; height: number; jpeg: string };

export type AISession = { provider: 'codex' | 'claude'; id: string; name: string };

export type SharedSource = { id: string; deviceId: string; deviceName: string; name: string;
  kind: 'terminal' | 'window' | 'chat'; interactive: boolean;
  // Absent when the computer does not offer to stay unlocked.
  keepUnlocked?: boolean; aiWorkspace?: boolean; workspaceId?: string; provider?: 'codex' | 'claude'; sessionId?: string };

let requestCounter = 0;

// Keeps typing, clicks and scrolling in order while the previous action is still being delivered.
type Live = { type: 'input'; text: string; enter: false } | { type: 'key'; key: string; modifiers: string[] }
  | { type: 'pointer'; frameId: number; x: number; y: number; button: 'left' | 'right' }
  | { type: 'scroll'; frameId: number; x: number; y: number; deltaX: number; deltaY: number }
  | { type: 'drag'; frameId: number; points: { x: number; y: number }[]; durationMs: number; button: 'left' }
  | { type: 'keepUnlocked'; on: boolean };

export function useRelay(server: string, token: string) {
  const [sources, setSources] = useState<SharedSource[]>([]);
  const [selected, setSelected] = useState<SharedSource | null>(null);
  const [text, setText] = useState('');
  const [sessions, setSessions] = useState<AISession[]>([]);
  const available = useRef<SharedSource[]>([]);
  const [frame, setFrame] = useState<WindowFrame | null>(null);
  const [status, setStatus] = useState('Connecting…');
  const [ready, setReady] = useState(false);
  const [discovering, setDiscovering] = useState(true);
  const [pending, setPending] = useState(false);
  const [notice, setNoticeText] = useState('');
  const [failed, setFailed] = useState(false);
  function setNotice(text: string, failed = false) { setNoticeText(text); setFailed(failed); }
  const socket = useRef<WebSocket | null>(null);
  const selection = useRef<SharedSource | null>(null);
  const subscribed = useRef(false);
  const inFlight = useRef<string | null>(null);
  // Text whose delivery failed or is unknown, returned to the composer but never resent automatically.
  const [undelivered, setUndelivered] = useState<{ text: string } | null>(null);
  const inFlightText = useRef<string | null>(null);
  const queue = useRef<Live[]>([]);
  const done = useRef('');
  // The relay disconnects peers that send too often, so fast typing is joined instead.
  const pace = useRef<{ interval: number; last: number; timer?: ReturnType<typeof setTimeout> }>({ interval: 200, last: 0 });
  function returnText() { if (inFlightText.current !== null) setUndelivered({ text: inFlightText.current }); }
  function resetDelivery() {
    subscribed.current = false; inFlight.current = null; inFlightText.current = null; queue.current = [];
    clearTimeout(pace.current.timer); pace.current.timer = undefined;
    setReady(false); setPending(false); setSessions([]);
  }
  useEffect(() => {
    resetDelivery(); setUndelivered(null); selection.current = null; setSelected(null); setSources([]); setText(''); setFrame(null);
    setStatus('Connecting…');
    let stopped = false;
    let background = AppState.currentState != null && AppState.currentState !== 'active';
    let rejected = false;
    let protocolRetries = 0;
    let deliveryUncertain = false;
    let disconnect: (() => void) | undefined;
    let retry: ReturnType<typeof setTimeout>;
    let handshake: ReturnType<typeof setTimeout>;
    let heartbeat: ReturnType<typeof setInterval>;
    function connect() {
      if (stopped || background || rejected || socket.current) return;
      clearTimeout(retry);
      setStatus('Connecting…'); setDiscovering(true);
      // React Native needs a string here; unlike a browser it rejects a URL object.
      const ws = new WebSocket(`${server.replace(/^http/, 'ws')}/v1/connect`);
      socket.current = ws;
      const current = () => !stopped && socket.current === ws;
      let awaitingPong = false;
      // A phone that changed networks or slept keeps a socket that looks open but is
      // dead, and its close event can take minutes. Replace it without waiting.
      const abandon = () => { lost(1006); ws.close(); };
      disconnect = abandon;
      handshake = setTimeout(abandon, 20_000);
      ws.onopen = () => { if (current()) ws.send(JSON.stringify({ type: 'auth', role: 'client', token })); };
      ws.onmessage = event => {
        if (!current()) return;
        awaitingPong = false;
        let message;
        try { message = readRelayMessage(event.data); } catch { ws.close(4002, 'Invalid relay message'); return; }
        if (message.type === 'ready') {
          setStatus('Connected');
          if (!deliveryUncertain) setNotice('');
          pace.current.interval = message.inputInterval ?? 200;
          clearTimeout(handshake); clearInterval(heartbeat);
          if (message.heartbeat) heartbeat = setInterval(() => {
            if (awaitingPong) { abandon(); return; }
            awaitingPong = true;
            ws.send(JSON.stringify({ type: 'ping' }));
          }, 15_000);
        }
        if (message.type === 'sources') {
          setDiscovering(false);
          available.current = message.sources;
          setSources(message.sources);
          const current = selection.current;
          const updated: SharedSource | undefined = message.sources.find((source: SharedSource) => source.id === current?.id && source.deviceId === current?.deviceId);
          if (updated) {
            if (updated.kind !== current?.kind) { resetDelivery(); setText(''); setFrame(null); }
            selection.current = updated;
            setSelected(updated);
            if (!subscribed.current) ws.send(JSON.stringify({ type: 'subscribe', deviceId: updated.deviceId, sourceId: updated.id }));
          } else if (current) { resetDelivery(); setSelected(null); selection.current = null; setText(''); setFrame(null); }
        }
        if (message.type === 'subscribed' && message.deviceId === selection.current?.deviceId
          && message.sourceId === selection.current?.id) { subscribed.current = true; setReady(true); }
        if (message.type === 'frame' && subscribed.current && selection.current?.kind === 'window' && message.sourceId === selection.current?.id) setFrame(message);
        if (message.type === 'screen' && subscribed.current && selection.current?.kind !== 'window' && message.sourceId === selection.current?.id) { setText(message.text); setSessions(selection.current?.aiWorkspace ? message.sessions ?? [] : []); }
        if (message.type === 'source.closed') { resetDelivery(); setText(''); setFrame(null); setNotice('The shared source closed.', true); }
        if (message.type === 'result' && inFlight.current !== null && message.requestId === inFlight.current) {
          if (!message.ok) returnText();
          const typed = inFlightText.current !== null;
          inFlight.current = null; inFlightText.current = null; setPending(false);
          if (message.ok) setNotice(typed ? 'Sent.' : done.current);
          else {
            // Later keystrokes were aimed at the same place, so they must not land somewhere else.
            queue.current = [];
            setNotice(message.error || 'Input delivery failed. Check the shared source before trying again.', true);
          }
          if (message.ok && message.openedSourceId && selection.current?.aiWorkspace) {
            const opened = available.current.find(source => source.id === message.openedSourceId && source.deviceId === selection.current?.deviceId && source.workspaceId === selection.current?.id);
            if (opened) select(opened);
          }
          pump();
        }
      };
      function lost(code: number) {
        if (!current()) return;
        clearTimeout(handshake); clearInterval(heartbeat); socket.current = null;
        deliveryUncertain ||= inFlight.current !== null || queue.current.length > 0;
        returnText(); resetDelivery(); setSources([]); setFrame(null); setText('');
        setDiscovering(true);
        setNotice('Connection lost. Check the shared source before resending any pending input.', true);
        rejected = code === 1008;
        const protocolError = code === 1002 || code === 4002;
        const retryProtocol = !protocolError || protocolRetries++ < 1;
        setStatus(rejected ? 'Sign in again to reconnect' : protocolError && !retryProtocol ? 'Relay protocol error · update the app to reconnect' : 'Disconnected · reconnecting…');
        if (!rejected && retryProtocol && !background) retry = setTimeout(connect, 3000);
      }
      ws.onclose = event => lost(event.code);
      ws.onerror = () => ws.close();
    }
    const activity = AppState.addEventListener('change', state => {
      const paused = state !== 'active';
      if (paused === background) return;
      background = paused;
      clearTimeout(retry);
      if (background) disconnect?.();
      else { protocolRetries = 0; connect(); }
    });
    connect();
    return () => { stopped = true; activity.remove(); clearTimeout(retry); clearTimeout(handshake); clearInterval(heartbeat); socket.current?.close(); socket.current = null; };
  }, [server, token]);
  function select(source: SharedSource) {
    if (socket.current?.readyState !== WebSocket.OPEN) { setNotice('Wait for the connection before selecting a source.', true); return; }
    resetDelivery(); selection.current = source; setSelected(source); setText(''); setFrame(null); setNotice('');
    socket.current?.send(JSON.stringify({ type: 'subscribe', deviceId: source.deviceId, sourceId: source.id }));
  }
  function deliver(payload: object) {
    if (!subscribed.current || !selection.current?.interactive || inFlight.current !== null || socket.current?.readyState !== WebSocket.OPEN) return false;
    const requestId = `${Date.now()}-${++requestCounter}`; inFlight.current = requestId;
    const { type, on } = payload as { type: string; on?: boolean };
    done.current = type !== 'keepUnlocked' ? '' : on ? 'Your computer stays unlocked while this window is shared. Anyone at it can use it.' : 'Your computer can lock itself again.';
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
    if (queue.current.length || !deliver({ type: 'input', text, enter })) return false; // Never overtake waiting keystrokes.
    inFlightText.current = text;
    return true;
  };
  const type = (text: string) => live({ type: 'input', text, enter: false });
  const pressKey = (key: string, modifiers: string[] = [], repeated = false) => live({ type: 'key', key, modifiers }, repeated);
  const keepUnlocked = (on: boolean) => live({ type: 'keepUnlocked', on });
  const pointer = (x: number, y: number, button: 'left' | 'right' = 'left', frameId = frame?.frameId) => {
    if (!frame || selected?.kind !== 'window' || frameId === undefined) return false;
    if (![x, y].every(value => Number.isFinite(value) && value >= 0 && value <= 1)) return false;
    return live({ type: 'pointer', frameId, x, y, button });
  };
  const scroll = (x: number, y: number, deltaX: number, deltaY: number) => {
    if (!frame || selected?.kind !== 'window') return false;
    return live({ type: 'scroll', frameId: frame.frameId, x, y, deltaX, deltaY });
  };
  const drag = (points: { x: number; y: number }[], durationMs: number, frameId = frame?.frameId) => {
    if (!frame || selected?.kind !== 'window' || frameId === undefined) return false;
    return live({ type: 'drag', frameId, points, durationMs, button: 'left' });
  };
  const manage = (command: string) => !!selection.current?.aiWorkspace && !queue.current.length && deliver({ type: 'input', text: command, enter: true });
  function clear() { resetDelivery(); selection.current = null; setSelected(null); setText(''); setFrame(null); setNotice(''); }
  const interactive = ready && !!selected?.interactive;
  return { sessions, manage, keepUnlocked, scroll, drag, frame, pointer, pressKey, type, clear, sources, selected, interactive, text, status, ready, discovering, pending, notice, failed, select, input, undelivered };
}
