import { useEffect, useRef, useState } from 'react';
import { allow, language, listen } from './microphone';
import { base64, encoder, rate } from './sound';
import type { useRelay } from './useRelay';

export const longest = 5 * 60;
// Two seconds at least, so a piece is worth its trip, and three at most, so that it gets through a weak network.
const least = 2 * rate, most = 3 * rate;
// How long a recording waits for a connection. The computer keeps what it has of it meanwhile.
const patience = 5 * 60_000;
let counter = 0;

// Records, sends what was said to the computer piece by piece while it is being said, and hands over the text at the end.
// Speaking goes on while the connection is gone, and what was said in the meantime follows.
export function useDictation(relay: Pick<ReturnType<typeof useRelay>, 'ask' | 'ready'>, onText: (text: string) => void) {
  const [state, setState] = useState<'off' | 'starting' | 'recording' | 'writing'>('off');
  const [seconds, setSeconds] = useState(0);
  const [problem, setProblem] = useState('');
  const current = useRef<{ finish(): void; cancel(problem?: string): void } | null>(null);
  const receive = useRef(onText); receive.current = onText;
  const latest = useRef(relay); latest.current = relay;
  const waiting = useRef(new Set<() => void>());
  const wake = () => { for (const go of [...waiting.current]) go(); };
  // Until something happens, or the time is up.
  const wait = (time: number) => new Promise<void>(resolve => {
    const go = () => { clearTimeout(timer); waiting.current.delete(go); resolve(); }, timer = setTimeout(go, time);
    waiting.current.add(go);
  });

  async function start() {
    if (current.current) return;
    const id = `${Date.now()}-${++counter}`, encode = encoder();
    let sound: number[] = [], heard = 0, part = 0, sending = false, finished = false, over = false, stop = () => {};
    // The microphone is let go of once; the phone refuses a second time.
    const release = () => { const close = stop; stop = () => {}; close(); };
    const end = (problem = '') => {
      if (over) return;
      over = true; release(); wake(); current.current = null; setState('off'); setProblem(problem);
    };
    // The computer counts each numbered piece once, so one whose fate is unknown is simply sent again.
    async function deliver(audio: string, last: boolean) {
      const number = part++;
      for (const since = Date.now(); !over;) {
        if (latest.current.ready) {
          const answer = await latest.current.ask({ type: 'dictate', dictationId: id, part: number, audio, last, language: language() });
          if (!answer.retry) return answer;
          if (over) break;
        }
        if (Date.now() - since > patience) return { error: 'The connection was gone for too long. Try again.' };
        await wait(latest.current.ready ? 2000 : patience);
      }
      return { error: '' };
    }
    async function send() {
      if (sending || over || !(finished || sound.length >= least)) return;
      sending = true;
      const piece = sound.slice(0, most); sound = sound.slice(most);
      const last = finished && !sound.length;
      const { error, text } = await deliver(base64(piece), last) as { error: string; text?: string };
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
      if (over) return;
      const close = await listen((samples, from) => {
        if (finished || over) return;
        const bytes = encode(samples, from);
        for (const byte of bytes) sound.push(byte);
        heard += bytes.length; setSeconds(Math.floor(heard / rate));
        if (heard >= longest * rate) finish(); else void send();
      }, finish);
      // Cancelled while the question about the microphone was still open.
      if (over) { close(); return; }
      stop = close; setState('recording');
    } catch (error) { end((error as Error).message); }
  }
  useEffect(() => { if (relay.ready) wake(); }, [relay.ready]);
  useEffect(() => () => current.current?.cancel(), []);
  return { state, seconds, problem, start: () => void start(), finish: () => current.current?.finish(), cancel: () => current.current?.cancel(), dismiss: () => setProblem('') };
}
