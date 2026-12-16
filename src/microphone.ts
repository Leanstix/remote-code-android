import { AppState } from 'react-native';
import { AudioModule, requestRecordingPermissionsAsync } from 'expo-audio';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { rate } from './sound';

export const language = () => Intl.DateTimeFormat().resolvedOptions().locale.split('-')[0].toLowerCase();

// Android asks once. After two refusals it stays silent, and only its own settings can change the answer.
export async function allow() {
  const { granted } = await requestRecordingPermissionsAsync();
  if (!granted) throw new Error("Allow the microphone for Remote Code in your phone's settings, then try again.");
  // The question covers the app, and Android lets only an app in front listen. Someone who went elsewhere is not recorded when they come back later.
  const since = Date.now();
  if (AppState.currentState === 'background') await new Promise<void>(resolve => {
    const back = AppState.addEventListener('change', state => { if (state === 'active') { back.remove(); resolve(); } });
  });
  if (Date.now() - since > 20_000) throw new Error('The microphone is allowed now. Tap Dictate to speak.');
}

// Listens until the function it gives back is called. Android lets no app listen that is not in front, which `onEnd` tells. Keeps the screen on meanwhile: a phone that sleeps stops the app.
export async function listen(onSound: (samples: Float32Array, rate: number) => void, onEnd: () => void) {
  const stream = new AudioModule.AudioStream({ sampleRate: rate, channels: 1, encoding: 'int16' });
  const hearing = stream.addListener('audioStreamBuffer', ({ data, sampleRate }) => onSound(Float32Array.from(new Int16Array(data), value => value / 32_768), sampleRate));
  const leaving = AppState.addEventListener('change', state => { if (state === 'background') onEnd(); });
  const stop = () => { leaving.remove(); hearing.remove(); stream.stop(); stream.release(); void deactivateKeepAwake('dictation').catch(() => {}); };
  try { await stream.start(); } catch { stop(); throw new Error('The microphone could not be used. Another app may be using it.'); }
  void activateKeepAwakeAsync('dictation').catch(() => {});
  return stop;
}
