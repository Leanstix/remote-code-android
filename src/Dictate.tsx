import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { useTheme } from './theme';
import { Button, Cursor, Sheet } from './ui';
import type { useDictation } from './useDictation';
import type { SharedSource, useRelay } from './useRelay';

const time = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
type Props = { relay: ReturnType<typeof useRelay>; source: SharedSource; dictation: ReturnType<typeof useDictation> };

// Speak instead of typing. The computer itself turns it into text, which waits in the message box to be read and sent.
export function Dictate({ relay, source, dictation: { state, seconds, start, finish, cancel } }: Props) {
  const { s } = useTheme();
  const [setup, setSetup] = useState(false);
  // The microphone is never left on without its buttons on screen.
  useEffect(() => cancel, []);
  if (source.dictation === undefined) return null;
  const writing = relay.ready && !source.away ? 'Writing' : 'Waiting for signal';
  return <>
    {state === 'off' ? <Button kind="plain" iconOnly icon="mic" label="Dictate" name="Dictate" hint="Speak your message" disabled={!relay.ready} onPress={() => source.dictation === 100 ? start() : setSetup(true)} />
      : state === 'writing' ? <View style={[s.state, { minHeight: 46 }]} accessible accessibilityLiveRegion="polite" accessibilityLabel={writing}><Cursor /><Text style={s.hint}>{writing}</Text></View>
      : <><View style={[s.state, { minHeight: 46 }]} accessible accessibilityRole="timer" accessibilityLabel={`Recording, ${time(seconds)}`}><Cursor /><Text style={[s.hint, { fontVariant: ['tabular-nums'] }]}>{time(seconds)}</Text></View>
        <Button kind="plain" iconOnly icon="close" label="Cancel" name="Cancel dictation" onPress={cancel} />
        <Button kind="main" iconOnly icon="check" label="Finish" name="Finish dictation" disabled={state === 'starting'} onPress={finish} /></>}
    {setup && <SetUp relay={relay} source={source} onClose={() => setSetup(false)} />}
  </>;
}

function SetUp({ relay, source, onClose }: Omit<Props, 'dictation'> & { onClose(): void }) {
  const { s } = useTheme();
  const [running, setRunning] = useState(false);
  const [problem, setProblem] = useState('');
  const done = source.dictation === 100;
  // What was already here when it stops moving is kept, so the same button goes on from there.
  useEffect(() => {
    if (!running || done) return;
    const timer = setTimeout(() => { setRunning(false); setProblem(`The download stopped. Check the connection of ${source.deviceName}, then go on.`); }, 60_000);
    return () => clearTimeout(timer);
  }, [running, source.dictation]);
  const go = async () => { setProblem(''); setRunning(true); const { error } = await relay.ask({ type: 'prepareDictation' }); if (error) { setProblem(error); setRunning(false); } };
  return <Sheet title="Set up dictation" onClose={onClose}>
    <Text style={s.text}>{done ? 'Dictation is ready. Press the microphone and speak.'
      : `${source.deviceName} turns what you say into text by itself, so no speech service gets to hear it. It needs to download about 160 MB for that, once.`}</Text>
    {running && !done && <Text style={s.hint} accessibilityLiveRegion="polite">Downloading, {source.dictation}%. You can close this and go on working.</Text>}
    {!!problem && !done && <Text style={s.error} accessibilityLiveRegion="polite">{problem}</Text>}
    {done ? <Button kind="main" label="Done" onPress={onClose} />
      : !running && <Button kind="main" label={source.dictation ? 'Continue the download' : 'Download'} onPress={() => void go()} />}
  </Sheet>;
}
