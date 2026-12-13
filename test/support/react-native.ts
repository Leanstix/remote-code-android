// Host primitives that record props, so the real screens can render without a device.
import React from 'react';
type Props = { children?: React.ReactNode; visible?: boolean };
export const View = 'View', Text = 'Text', TextInput = 'TextInput', Pressable = 'Pressable', ScrollView = 'ScrollView',
  Switch = 'Switch', Image = 'Image', KeyboardAvoidingView = 'KeyboardAvoidingView';
export const StatusBar = () => null;
export const SafeAreaProvider = 'SafeAreaProvider', SafeAreaView = 'SafeAreaView';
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
