import {readRelayMessage} from './relayMessages';
import { useEffect, useRef, useState } from 'react';

export type WindowFrame = { sourceId: string; frameId: number; width: number; height: number; jpeg: string };

export type SharedSource = { id: string; deviceId: string; deviceName: string; name: string;
  kind: 'terminal' | 'window'; interactive: boolean };

let requestCounter = 0;

export function useRelay(server: string, token: string) {
  const [sources, setSources] = useState<SharedSource[]>([]);
  const [selected, setSelected] = useState<SharedSource | null>(null);
  const [text, setText] = useState('');
  const [frame, setFrame] = useState<WindowFrame | null>(null);
  const [status, setStatus] = useState('Connecting…');
  const [ready, setReady] = useState(false);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState('');
  const socket = useRef<WebSocket | null>(null);
  const selection = useRef<SharedSource | null>(null);
  const subscribed = useRef(false);
  const inFlight = useRef<string | null>(null);
  // Text whose delivery failed or is unknown, returned to the composer but never resent automatically.
  const [undelivered, setUndelivered] = useState<{ text: string } | null>(null);
  const inFlightText = useRef<string | null>(null);
  function returnText() { if (inFlightText.current !== null) setUndelivered({ text: inFlightText.current }); }
  function resetDelivery() {
    subscribed.current = false; inFlight.current = null; inFlightText.current = null;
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
            selection.current = updated;
            setSelected(updated);
            if (!subscribed.current) ws.send(JSON.stringify({ type: 'subscribe', deviceId: updated.deviceId, sourceId: updated.id }));
          } else if (current) { resetDelivery(); setSelected(null); selection.current = null; setText(''); setFrame(null); }
        }
        if (message.type === 'subscribed' && message.deviceId === selection.current?.deviceId
          && message.sourceId === selection.current?.id) { subscribed.current = true; setReady(true); }
        if (message.type === 'frame' && subscribed.current && selection.current?.kind === 'window' && message.sourceId === selection.current?.id) setFrame(message);
        if (message.type === 'screen' && subscribed.current && selection.current?.kind === 'terminal' && message.sourceId === selection.current?.id) setText(message.text);
        if (message.type === 'source.closed') { resetDelivery(); setText(''); setFrame(null); setNotice('The shared source closed.'); }
        if (message.type === 'result' && inFlight.current !== null && message.requestId === inFlight.current) {
          if (!message.ok) returnText();
          inFlight.current = null; inFlightText.current = null; setPending(false); setNotice(message.ok ? (selection.current?.kind === 'window' ? 'Input delivered to the window.' : 'Input delivered to the terminal.') : message.error || 'Input delivery failed. Check the shared source before trying again.');
        }
      };
      function lost(code: number) {
        if (!current()) return;
        clearTimeout(handshake); clearInterval(heartbeat); socket.current = null;
        returnText(); resetDelivery(); setSources([]); setFrame(null); setText('');
        setNotice('Connection lost. Check the shared source before resending any pending input.');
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
    if (socket.current?.readyState !== WebSocket.OPEN) { setNotice('Wait for the connection before selecting a source.'); return; }
    resetDelivery(); selection.current = source; setSelected(source); setText(''); setFrame(null); setNotice('');
    socket.current?.send(JSON.stringify({ type: 'subscribe', deviceId: source.deviceId, sourceId: source.id }));
  }
  function deliver(payload: object) {
    if (!subscribed.current || !selection.current?.interactive || inFlight.current !== null || socket.current?.readyState !== WebSocket.OPEN) return false;
    const requestId = `${Date.now()}-${++requestCounter}`; inFlight.current = requestId;
    setPending(true); setNotice('Sending…');
    socket.current.send(JSON.stringify({ ...payload, requestId }));
    return true;
  }
  function clear() { resetDelivery(); selection.current = null; setSelected(null); setText(''); setFrame(null); setReady(false); }
  const input = (text: string, enter = true) => {
    if (!deliver({ type: 'input', text, enter })) return false;
    inFlightText.current = text;
    return true;
  };
  const pressKey = (key: string, modifiers: string[] = []) => deliver({ type: 'key', key, modifiers });
  const pointer = (x: number, y: number, button: 'left' | 'right' = 'left') => {
    if (!frame || selected?.kind !== 'window') return false;
    if (![x, y].every(value => Number.isFinite(value) && value >= 0 && value <= 1)) return false;
    return deliver({ type: 'pointer', frameId: frame.frameId, x, y, button });
  };
  const scroll = (x: number, y: number, deltaX: number, deltaY: number) => {
    if (!frame || selected?.kind !== 'window') return false;
    return deliver({ type: 'scroll', frameId: frame.frameId, x, y, deltaX, deltaY });
  };
  const drag = (points: { x: number; y: number }[], durationMs: number, frameId = frame?.frameId) => {
    if (!frame || selected?.kind !== 'window' || frameId === undefined) return false;
    return deliver({ type: 'drag', frameId, points, durationMs, button: 'left' });
  };
  return { scroll, drag, frame, pointer, pressKey, clear, sources, selected, text, status, ready, pending, notice, select, input, undelivered };
}
