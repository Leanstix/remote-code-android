import { useEffect, useRef, useState } from 'react';

export type SharedSource = { id: string; deviceId: string; deviceName: string; name: string;
  kind: 'terminal' | 'window'; interactive: boolean };

let requestCounter = 0;

export function useRelay(server: string, token: string) {
  const [sources, setSources] = useState<SharedSource[]>([]);
  const [selected, setSelected] = useState<SharedSource | null>(null);
  const [text, setText] = useState('');
  const [status, setStatus] = useState('Connecting…');
  const [ready, setReady] = useState(false);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState('');
  const socket = useRef<WebSocket | null>(null);
  const selection = useRef<SharedSource | null>(null);
  useEffect(() => {
    let stopped = false;
    let retry: ReturnType<typeof setTimeout>;
    function connect() {
      const url = new URL('/v1/connect', server);
      url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(url);
      socket.current = ws;
      ws.onopen = () => ws.send(JSON.stringify({ type: 'auth', role: 'client', token }));
      ws.onmessage = event => {
        if (stopped) return;
        const message = JSON.parse(event.data);
        if (message.type === 'ready') setStatus('Connected');
        if (message.type === 'sources') {
          setSources(message.sources);
          const current = selection.current;
          if (current && message.sources.some((source: SharedSource) => source.id === current.id && source.deviceId === current.deviceId)) {
            ws.send(JSON.stringify({ type: 'subscribe', deviceId: current.deviceId, sourceId: current.id }));
          } else if (current) { setReady(false); setSelected(null); selection.current = null; setText(''); }
        }
        if (message.type === 'subscribed') setReady(true);
        if (message.type === 'screen' && message.sourceId === selection.current?.id) setText(message.text);
        if (message.type === 'source.closed') { setReady(false); setText(''); setNotice('The shared source closed.'); }
        if (message.type === 'result') {
          setPending(false); setNotice(message.ok ? 'Input delivered to the terminal.' : message.error);
        }
      };
      ws.onclose = event => {
        if (stopped) return;
        setReady(false); setSources([]); setPending(false);
        setNotice('Connection lost. Check the terminal before resending any pending input.');
        setStatus(event.code === 1008 ? 'Sign in again to reconnect' : 'Disconnected · reconnecting…');
        if (event.code !== 1008) retry = setTimeout(connect, 3000);
      };
      ws.onerror = () => ws.close();
    }
    connect();
    return () => { stopped = true; clearTimeout(retry); socket.current?.close(); };
  }, [server, token]);
  function select(source: SharedSource) {
    selection.current = source; setSelected(source); setText(''); setReady(false); setNotice('');
    socket.current?.send(JSON.stringify({ type: 'subscribe', deviceId: source.deviceId, sourceId: source.id }));
  }
  function deliver(payload: object) {
    if (!ready || !selected?.interactive || pending || socket.current?.readyState !== WebSocket.OPEN) return false;
    setPending(true); setNotice('Sending…');
    socket.current.send(JSON.stringify({ ...payload, requestId: `${Date.now()}-${++requestCounter}` }));
    return true;
  }
  function clear() { selection.current = null; setSelected(null); setText(''); setReady(false); }
  const input = (text: string) => deliver({ type: 'input', text, enter: true });
  const pressKey = (key: string) => deliver({ type: 'key', key });
  return { pressKey, clear, sources, selected, text, status, ready, pending, notice, select, input };
}
