import { AudioModule, requestRecordingPermissionsAsync } from 'expo-audio';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { rate } from './sound';

export const language = () => Intl.DateTimeFormat().resolvedOptions().locale.split('-')[0].toLowerCase();

// Android asks once. After two refusals it stays silent, and only its own settings can change the answer.
export async function allow() {
  const { granted } = await requestRecordingPermissionsAsync();
  if (!granted) throw new Error("Allow the microphone for Remote Code in your phone's settings, then try again.");
}

// Listens until the function it gives back is called, and keeps the screen on meanwhile: a phone that sleeps stops the app.
export async function listen(onSound: (samples: Float32Array, rate: number) => void) {
  const stream = new AudioModule.AudioStream({ sampleRate: rate, channels: 1, encoding: 'int16' });
  const hearing = stream.addListener('audioStreamBuffer', ({ data, sampleRate }) => onSound(Float32Array.from(new Int16Array(data), value => value / 32_768), sampleRate));
  const stop = () => { hearing.remove(); stream.stop(); stream.release(); void deactivateKeepAwake('dictation').catch(() => {}); };
  try { await stream.start(); } catch { stop(); throw new Error('The microphone could not be used. Another app may be using it.'); }
  void activateKeepAwakeAsync('dictation').catch(() => {});
  return stop;
}
