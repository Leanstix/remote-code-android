// Host primitives that record props, so the real screens can render without a device.
import React from 'react';
type Props = { children?: React.ReactNode; visible?: boolean };
export const View = 'View', Text = 'Text', TextInput = 'TextInput', Pressable = 'Pressable', ScrollView = 'ScrollView',
  Switch = 'Switch', Image = 'Image', KeyboardAvoidingView = 'KeyboardAvoidingView';
export const StatusBar = () => null;
export const SafeAreaProvider = 'SafeAreaProvider', SafeAreaView = 'SafeAreaView';
export const useSafeAreaInsets = () => ({ top: 0, bottom: 0, left: 0, right: 0 });
export const Path = 'Path', Rect = 'Rect';
export default 'Svg';
export const useFonts = () => [true, null];
export const Geist_400Regular = 1, Geist_500Medium = 2, Geist_600SemiBold = 3, GeistMono_400Regular = 4;
export const scheme = { value: 'light' };
export const useColorScheme = () => scheme.value;
export const Vibration = { vibrate: () => {} };
export const shared: string[] = [];
export const Share = { share: async ({ message }: { message: string }) => { shared.push(message); } };
export const AccessibilityInfo = { isReduceMotionEnabled: async () => false, addEventListener: () => ({ remove: () => {} }) };
const motion = () => ({ start: () => {}, stop: () => {} });
export const Easing = { out: () => undefined, cubic: undefined };
export const Animated = { View: 'View', Value: class { setValue() {} interpolate() { return 0; } }, timing: motion, delay: motion, loop: motion, sequence: motion };
export const Modal = (props: Props) => props.visible ? React.createElement('Modal', props as object) : null;
export const StyleSheet = { create: <T>(styles: T) => styles };
export const alerts: string[][] = [];
export const Alert = { alert: (...values: string[]) => { alerts.push(values); } };
export const storage = { items: new Map<string, string>(), locked: false };
const unlocked = () => { if (storage.locked) throw new Error('Keystore locked'); };
export const getItemAsync = async (key: string) => { unlocked(); return storage.items.get(key) ?? null; };
export const setItemAsync = async (key: string, value: string) => { unlocked(); storage.items.set(key, value); };
export const deleteItemAsync = async (key: string) => { unlocked(); storage.items.delete(key); };
export const display = { width: 400, height: 800 };
export const useWindowDimensions = () => display;
export const backHandlers: (() => boolean)[] = [];
export const appStateHandlers = new Set<(state: string) => void>();
export const AppState = {
  currentState: 'active',
  addEventListener: (_name: string, handler: (state: string) => void) => {
    appStateHandlers.add(handler); return { remove: () => { appStateHandlers.delete(handler); } };
  },
};
export function changeAppState(state: string) {
  AppState.currentState = state;
  for (const handler of appStateHandlers) handler(state);
}
export const BackHandler = { addEventListener: (_name: string, handler: () => boolean) => {
  backHandlers.push(handler); return { remove: () => { backHandlers.splice(backHandlers.indexOf(handler), 1); } };
} };
// A microphone that hears what a test says, and Android's question about it.
export const microphone = { streams: [] as any[], awake: false, broken: false, ask: async () => ({ granted: true }) };
export const requestRecordingPermissionsAsync = () => microphone.ask();
export const AudioModule = { AudioStream: class {
  on = false; released = false; hear?: (buffer: object) => void;
  constructor(public options: { sampleRate: number }) { microphone.streams.push(this); }
  addListener(_name: string, hear: (buffer: object) => void) { this.hear = hear; return { remove: () => { this.hear = undefined; } }; }
  async start() { if (microphone.broken) throw new Error('held by another app'); this.on = true; }
  // Like the phone, it refuses everything once it is released.
  use() { if (this.released) throw new Error('Cannot use shared object that was already released'); }
  stop() { this.use(); this.on = false; }
  release() { this.use(); this.released = true; }
  say(seconds: number) { this.hear?.({ data: new Int16Array(seconds * this.options.sampleRate).fill(8000).buffer, sampleRate: this.options.sampleRate, channels: 1 }); }
} };
export const activateKeepAwakeAsync = async () => { microphone.awake = true; };
export const deactivateKeepAwake = async () => { microphone.awake = false; };
