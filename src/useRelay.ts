import {readRelayMessage} from './relayMessages';
import { apply, mark } from './changes';
import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

export type WindowFrame = { sourceId: string; frameId: number; width: number; height: number; jpeg: string };

// `openIn` is where else on the computer the conversation is open, such as VS Code.
export type AISession = { provider: 'codex' | 'claude'; id: string; name: string; status?: 'working' | 'ready'; openIn?: string };

export type SharedSource = { id: string; deviceId: string; deviceName: string; name: string;
  kind: 'terminal' | 'window' | 'chat'; interactive: boolean;
  // Absent when the computer does not offer to stay unlocked.
  keepUnlocked?: boolean; aiWorkspace?: boolean; workspaceId?: string; provider?: 'codex' | 'claude'; sessionId?: string;
  // Only newer computers report these.
  status?: 'working' | 'ready'; waiting?: Waiting[]; settings?: Setting[]; openIn?: string;
  // How much of what dictation needs is on the computer, from 0 to 100. Absent where it cannot turn speech into text.
  dictation?: number;
  // The computer lost its connection a moment ago and is expected back.
  away?: boolean };
export type Device = { id: string; name: string; online?: boolean; lastSeen?: number | null };
export type Entry = { who: 'you' | 'assistant' | 'step'; text: string; detail?: string };
export type Question = { id: string; question: string; options: string[]; many?: boolean; full?: string; about?: { text?: string; preview?: string }[] };
export type Waiting = { id: string; kind: 'approval' | 'question'; title: string; detail?: string; questions?: Question[] };
// `value` is missing when the computer uses something that is not offered here.
export type Setting = { id: 'permissions' | 'model' | 'effort'; value?: string; options: { value: string; label: string; about?: string }[] };
export type Reply = 'approve' | 'decline' | Record<string, string[]>;
// 'refused' needs a new sign-in and 'broken' an app update; neither is retried.
export type Link = 'connecting' | 'connected' | 'reconnecting' | 'refused' | 'broken';
export type Preview = { jpeg?: string; text?: string };
export const keyOf = (source: Pick<SharedSource, 'id' | 'deviceId'>) => `${source.deviceId}/${source.id}`;

// Keeps typing, clicks and scrolling in order while the previous action is still being delivered.
type Live = { type: 'input'; text: string; enter: false } | { type: 'key'; key: string; modifiers: string[] }
  | { type: 'pointer'; frameId: number; x: number; y: number; button: 'left' | 'right' }
  | { type: 'scroll'; frameId: number; x: number; y: number; deltaX: number; deltaY: number }
  | { type: 'drag'; frameId: number; points: { x: number; y: number }[]; durationMs: number; button: 'left' }
  | { type: 'keepUnlocked'; on: boolean };

let requestCounter = 0;
const nextRequest = () => `${Date.now()}-${++requestCounter}`;

export function useRelay(server: string, token: string) {
  const [sources, setSources] = useState<SharedSource[]>([]);
  const [selected, setSelected] = useState<SharedSource | null>(null);
  const [text, setText] = useState('');
  // What each AI workspace could open when it was last looked at, so the list stays while a conversation is open.
  const [sessions, setSessions] = useState<Record<string, AISession[]>>({});
  const [messages, setMessages] = useState<Entry[] | null>(null);
  const [devices, setDevices] = useState<Device[] | null>(null);
  const [previews, setPreviews] = useState<Record<string, Preview>>({});
  const [features, setFeatures] = useState<string[]>([]);
  const replies = useRef(new Map<string, (error: string, text?: string, retry?: boolean) => void>());
  // A workspace command chosen while another conversation is open, sent once the workspace answers.
  const queued = useRef<string | null>(null);
  const available = useRef<SharedSource[]>([]);
  const [frame, setFrame] = useState<WindowFrame | null>(null);
  const [link, setLink] = useState<Link>('connecting');
  const [ready, setReady] = useState(false);
  // Until the relay has listed what is shared, an empty list must not be shown as "nothing shared".
  const [discovering, setDiscovering] = useState(true);
  const [pending, setPending] = useState(false);
  const [notice, setNoticeText] = useState('');
  const [failed, setFailed] = useState(false);
  function setNotice(text: string, failed = false) { setNoticeText(text); setFailed(failed); }
  const socket = useRef<WebSocket | null>(null);
  const selection = useRef<SharedSource | null>(null);
  const subscribed = useRef(false);
  // Asked for once on every connection. A second answer would hold changes to a screen that has moved on since.
  const asked = useRef(false);
  // The last screen of the open conversation as the relay wrote it. After a lost connection only what is new since then is sent.
  const screen = useRef<{ of: string; text: string } | null>(null);
  const inFlight = useRef<string | null>(null);
  // Text whose delivery failed or is unknown, returned to the composer but never resent automatically.
  const [undelivered, setUndelivered] = useState<{ text: string } | null>(null);
  const inFlightText = useRef<string | null>(null);
  const queue = useRef<Live[]>([]);
  const done = useRef('');
  // The relay disconnects peers that send too often, so fast typing is joined instead.
  const pace = useRef<{ interval: number; last: number; timer?: ReturnType<typeof setTimeout> }>({ interval: 200, last: 0 });
  function returnText() { if (inFlightText.current !== null) setUndelivered({ text: inFlightText.current }); }
  const subscribe = (source: SharedSource) => {
    asked.current = true;
    socket.current?.send(JSON.stringify({ type: 'subscribe', deviceId: source.deviceId, sourceId: source.id, changes: true,
      ...(screen.current?.of === keyOf(source) ? { holds: mark(screen.current.text) } : {}) }));
  };
  function resetDelivery(keep = false) {
    subscribed.current = asked.current = false; inFlight.current = null; inFlightText.current = null; queue.current = [];
    clearTimeout(pace.current.timer); pace.current.timer = undefined;
    queued.current = null;
    setReady(false); setPending(false); if (!keep) { screen.current = null; setMessages(null); }
  }
  useEffect(() => {
    resetDelivery(); setUndelivered(null); selection.current = null; setSelected(null); setSources([]); setText(''); setFrame(null);
    setSessions({}); setDevices(null); setPreviews({}); setFeatures([]);
    setLink('connecting'); setDiscovering(true);
    let stopped = false, tries = 0;
    available.current = [];
    let background = AppState.currentState != null && AppState.currentState !== 'active';
    let rejected = false;
    let protocolRetries = 0;
    let disconnect: (() => void) | undefined;
    let retry: ReturnType<typeof setTimeout>;
    let handshake: ReturnType<typeof setTimeout>;
    let heartbeat: ReturnType<typeof setInterval>;
    function connect() {
      if (stopped || background || rejected || socket.current) return;
      clearTimeout(retry);
      // React Native needs a string here; unlike a browser it rejects a URL object.
      const ws = new WebSocket(`${server.replace(/^http/, 'ws')}/v1/connect`);
      socket.current = ws;
      const current = () => !stopped && socket.current === ws;
      // A weak network may stay silent for a while and go on. Three questions without any answer are a dead link.
      let silent = 0;
      // A phone that changed networks or slept keeps a socket that looks open but is
      // dead, and its close event can take minutes. Replace it without waiting.
      const abandon = () => { lost(1006); ws.close(); };
      disconnect = abandon;
      handshake = setTimeout(abandon, 45_000);
      ws.onopen = () => { if (current()) ws.send(JSON.stringify({ type: 'auth', role: 'client', token })); };
      ws.onmessage = event => {
        if (!current()) return;
        silent = 0;
        let message;
        try {
          message = readRelayMessage(event.data);
          const open = selection.current, about = message.type === 'screen' || message.type === 'screen.changes' ? message.sourceId : undefined;
          if (about !== undefined && subscribed.current && open && open.kind !== 'window' && open.id === about) {
            let text = event.data as string;
            if (message.type === 'screen.changes') {
              // Changes to another screen than the one here are of no use. Ask for all of it, and ignore the rest until it comes.
              try { text = apply(screen.current?.text, message.steps); } catch { screen.current = null; subscribed.current = false; setReady(false); subscribe(open); return; }
              message = readRelayMessage(text);
            }
            screen.current = { of: keyOf(open), text };
          }
        } catch { ws.close(4002, 'Invalid relay message'); return; }
        if (message.type === 'ready') {
          setLink('connected'); tries = 0;
          pace.current.interval = message.inputInterval ?? 200;
          setFeatures(message.features ?? []);
          // Older servers close the connection on messages they do not know.
          if (message.features?.includes('devices')) ws.send(JSON.stringify({ type: 'watch' }));
          clearTimeout(handshake); clearInterval(heartbeat);
          if (message.heartbeat) heartbeat = setInterval(() => {
            if (silent >= 3) { abandon(); return; }
            silent++;
            ws.send(JSON.stringify({ type: 'ping' }));
          }, 15_000);
        }
        if (message.type === 'devices') setDevices(message.devices);
        if (message.type === 'preview') setPreviews(all => ({ ...all, [keyOf({ id: message.sourceId, deviceId: message.deviceId })]: { jpeg: message.jpeg, text: message.text } }));
        if (message.type === 'result') { replies.current.get(message.requestId)?.(message.ok ? '' : message.error || 'That could not be delivered. Try again.', message.text, message.retry); replies.current.delete(message.requestId); }
        if (message.type === 'sources') {
          available.current = message.sources; setDiscovering(false);
          setSources(message.sources);
          const current = selection.current;
          const updated: SharedSource | undefined = message.sources.find((source: SharedSource) => source.id === current?.id && source.deviceId === current?.deviceId);
          if (updated) {
            if (updated.kind !== current?.kind) { resetDelivery(); setText(''); setFrame(null); }
            selection.current = updated;
            setSelected(updated);
            if (!asked.current) subscribe(updated);
          } else if (current) { resetDelivery(); setSelected(null); selection.current = null; setText(''); setFrame(null); }
        }
        if (message.type === 'subscribed' && message.deviceId === selection.current?.deviceId
          && message.sourceId === selection.current?.id) {
          subscribed.current = true; setReady(true);
          const command = queued.current; queued.current = null;
          if (command) deliver({ type: 'input', text: command, enter: true });
        }
        if (message.type === 'frame' && subscribed.current && selection.current?.kind === 'window' && message.sourceId === selection.current?.id) setFrame(message);
        if (message.type === 'screen' && subscribed.current && selection.current?.kind !== 'window' && message.sourceId === selection.current?.id) {
          setText(message.text); setMessages(message.messages ?? null);
          const { sessions } = message, workspace = selection.current;
          if (sessions && workspace?.aiWorkspace) setSessions(all => ({ ...all, [keyOf(workspace)]: sessions }));
        }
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
        for (const settle of replies.current.values()) settle('The connection was lost. Check whether your answer arrived.');
        replies.current.clear();
        const uncertain = inFlight.current !== null || queue.current.length > 0;
        // What was last seen stays to be read. Only pictures go, as they would invite clicks on what may have moved.
        returnText(); resetDelivery(true); setFrame(null);
        if (!available.current.length) setDiscovering(true);
        // With nothing under way the connection banner already says everything.
        if (uncertain) setNotice('Connection lost. Check the shared source before resending any pending input.', true);
        rejected = code === 1008;
        // One unreadable message may be a damaged connection; a second means this app is too old.
        const broken = (code === 1002 || code === 4002) && protocolRetries++ >= 1;
        setLink(rejected ? 'refused' : broken ? 'broken' : 'reconnecting');
        if (!rejected && !broken && !background) retry = setTimeout(connect, Math.min(3000, 1000 * 2 ** tries++));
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
    subscribe(source);
  }
  function deliver(payload: object) {
    if (!subscribed.current || !selection.current?.interactive || inFlight.current !== null || socket.current?.readyState !== WebSocket.OPEN) return false;
    const requestId = nextRequest(); inFlight.current = requestId;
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
  // Conversations are started, opened and closed through their workspace, whichever of them is on screen.
  function manage(workspace: SharedSource, command: string) {
    const current = selection.current;
    if (current && keyOf(current) === keyOf(workspace) && subscribed.current) return !queue.current.length && deliver({ type: 'input', text: command, enter: true });
    select(workspace);
    if (selection.current !== workspace) return false;
    queued.current = command; setPending(true);
    return true;
  }
  // `said` is shown once the computer confirms it.
  const command = (text: string, said = '') => {
    if (queue.current.length || !deliver({ type: 'input', text, enter: true })) return false;
    done.current = said;
    return true;
  };
  // Answers something an assistant is waiting for, without opening its conversation. Resolves to the reason when it fails.
  const respond = (source: SharedSource, waitingId: string, reply: Reply) => new Promise<string>(resolve => {
    if (socket.current?.readyState !== WebSocket.OPEN) { resolve('Wait for the connection, then try again.'); return; }
    const requestId = nextRequest();
    replies.current.set(requestId, resolve);
    socket.current.send(JSON.stringify({ type: 'respond', requestId, deviceId: source.deviceId, sourceId: source.id, waitingId, reply }));
  });
  // For the selected conversation, beside whatever is being sent to it.
  const ask = (payload: object) => new Promise<{ error: string; text?: string; retry?: boolean }>(resolve => {
    if (!subscribed.current || socket.current?.readyState !== WebSocket.OPEN) { resolve({ error: 'Wait for the connection, then try again.', retry: true }); return; }
    const requestId = nextRequest();
    replies.current.set(requestId, (error, text, retry) => resolve(socket.current ? { error, text, retry } : { error: 'The connection was lost. Try again.', retry: true }));
    socket.current.send(JSON.stringify({ ...payload, requestId }));
  });
  function preview(shown: SharedSource[]) {
    if (!features.includes('preview') || socket.current?.readyState !== WebSocket.OPEN) return;
    for (const source of shown) socket.current.send(JSON.stringify({ type: 'preview', deviceId: source.deviceId, sourceId: source.id }));
  }
  function clear() { resetDelivery(); selection.current = null; setSelected(null); setText(''); setFrame(null); setNotice(''); }
  const interactive = ready && !!selected?.interactive;
  return { sessions, messages, devices, previews, features, respond, ask, preview, command, manage, keepUnlocked, scroll, drag, frame, pointer, pressKey, type, clear, sources, selected, interactive, text, link, discovering, ready, pending, notice, failed, select, input, undelivered };
}
