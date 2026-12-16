import { useEffect, useRef, useState } from 'react';
import { allow, language, listen } from './microphone';
import { base64, encoder, rate } from './sound';
import type { useRelay } from './useRelay';

export const longest = 5 * 60;
// Two seconds at least, so a piece is worth its trip, and nine at most, which the relay still takes.
const least = 2 * rate, most = 9 * rate;
const lost = 'The connection was lost while you were speaking. Try again.';
let counter = 0;

// Records, sends what was said to the computer piece by piece while it is being said, and hands over the text at the end.
export function useDictation(relay: Pick<ReturnType<typeof useRelay>, 'ask' | 'ready'>, onText: (text: string) => void) {
  const [state, setState] = useState<'off' | 'starting' | 'recording' | 'writing'>('off');
  const [seconds, setSeconds] = useState(0);
  const [problem, setProblem] = useState('');
  const current = useRef<{ finish(): void; cancel(problem?: string): void } | null>(null);
  const receive = useRef(onText); receive.current = onText;
  const ready = useRef(relay.ready); ready.current = relay.ready;
  const listening = useRef(false);
  const back = useRef<(() => void) | null>(null);

  async function start() {
    if (current.current) return;
    const id = `${Date.now()}-${++counter}`, encode = encoder();
    let sound: number[] = [], heard = 0, sending = false, finished = false, over = false, stop = () => {};
    // The microphone is let go of once; the phone refuses a second time.
    const release = () => { const close = stop; stop = () => {}; close(); };
    const end = (problem = '') => {
      if (over) return;
      over = true; listening.current = false; release(); back.current?.(); current.current = null; setState('off'); setProblem(problem);
    };
    async function send() {
      if (sending || over || !(finished || sound.length >= least)) return;
      sending = true;
      const piece = sound.slice(0, most); sound = sound.slice(most);
      const last = finished && !sound.length;
      const { error, text } = await relay.ask({ type: 'dictate', dictationId: id, audio: base64(piece), last, language: language() });
      sending = false;
      if (over) return;
      if (error) { end(error); return; }
      if (!last) { void send(); return; }
      end(text ? '' : 'Nothing was heard. Try again, closer to the microphone.');
      if (text) receive.current(text);
    }
    const finish = () => { if (finished || over) return; finished = true; release(); setState('writing'); void send(); };
    current.current = { finish, cancel: end };
    setProblem(''); setSeconds(0); setState('starting');
    try {
      await allow();
      // Android puts its question in front of the app, and an app that is not in front lets go of its connection.
      if (!over && !ready.current) await new Promise<void>(resolve => {
        const timer = setTimeout(resolve, 20_000);
        back.current = () => { clearTimeout(timer); back.current = null; resolve(); };
      });
      if (over) return;
      if (!ready.current) { end(lost); return; }
      const close = await listen((samples, from) => {
        if (finished || over) return;
        const bytes = encode(samples, from);
        for (const byte of bytes) sound.push(byte);
        heard += bytes.length; setSeconds(Math.floor(heard / rate));
        if (heard >= longest * rate) finish(); else void send();
      });
      if (over) { close(); return; }
      listening.current = true; stop = close; setState('recording');
    } catch (error) { end((error as Error).message); }
  }
  // Without the conversation there is nowhere to send it to.
  useEffect(() => { if (relay.ready) back.current?.(); else if (listening.current) current.current?.cancel(lost); }, [relay.ready]);
  useEffect(() => () => current.current?.cancel(), []);
  return { state, seconds, problem, start: () => void start(), finish: () => current.current?.finish(), cancel: () => current.current?.cancel(), dismiss: () => setProblem('') };
}
