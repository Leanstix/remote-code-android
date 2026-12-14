import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, KeyboardAvoidingView, Modal, Pressable, ScrollView, Text, TextInput, View, type TextInputProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, type IconName } from './icons';
import { useTheme } from './theme';

type ButtonProps = { label: string; detail?: string; onPress(): void; kind?: 'main' | 'plain' | 'danger'; icon?: IconName; name?: string; hint?: string; disabled?: boolean; on?: boolean;
  role?: 'button' | 'switch' | 'checkbox'; iconOnly?: boolean; grow?: boolean };
export function Button({ label, detail, onPress, kind, icon, name, hint, disabled, on, role = 'button', iconOnly, grow }: ButtonProps) {
  const { c, s } = useTheme();
  const color = kind === 'main' ? c.onBrand : kind === 'danger' ? c.callText : c.ink;
  return <Pressable accessibilityRole={role} accessibilityLabel={name ?? (detail ? label : undefined)} accessibilityHint={hint ?? detail} disabled={disabled} onPress={onPress}
    accessibilityState={{ disabled: !!disabled, ...(on === undefined ? {} : role === 'button' ? { selected: on } : { checked: on }) }}
    style={({ pressed }) => [s.button, kind === 'main' && s.buttonMain, kind === 'plain' && s.buttonPlain, kind === 'danger' && s.buttonDanger, on && s.buttonOn, iconOnly && s.square, grow && { flexGrow: 1 }, disabled && s.off, pressed && s.pressed]}>
    {icon && <Icon name={icon} size={20} color={color} />}
    {iconOnly ? null : detail ? <View style={s.buttonTwo}><Text style={[s.buttonText, s.strong, { color }]}>{label}</Text><Text style={s.buttonDetail}>{detail}</Text></View>
      : <Text style={[s.buttonText, { color }]}>{label}</Text>}</Pressable>;
}

export function Field({ style, ...props }: TextInputProps) {
  const { c, s } = useTheme();
  const [focus, setFocus] = useState(false);
  return <TextInput placeholderTextColor={c.mute} cursorColor={c.call} {...props} style={[s.input, focus && s.inputFocus, style]}
    onFocus={event => { setFocus(true); props.onFocus?.(event); }} onBlur={event => { setFocus(false); props.onBlur?.(event); }} />;
}

export const Choice = <T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly (readonly [NoInfer<T>, string])[]; onChange(value: NoInfer<T>): void }) => {
  const { c, s } = useTheme();
  return <View style={s.seg} accessibilityRole="radiogroup" accessibilityLabel={label}>{options.map(([option, text]) =>
    <Pressable key={option} style={[s.segItem, value === option && s.segOn]} accessibilityRole="radio" accessibilityState={{ checked: value === option }} onPress={() => onChange(option)}>
      <Text style={[s.segText, value === option && { color: c.ink }]}>{text}</Text></Pressable>)}</View>;
};

export const Command = ({ children }: { children: string }) => { const { s } = useTheme(); return <View style={s.command}><Text selectable style={s.commandText}>{children}</Text></View>; };

export function useCalm() {
  const [calm, setCalm] = useState(false);
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setCalm);
    const change = AccessibilityInfo.addEventListener('reduceMotionChanged', setCalm);
    return () => change.remove();
  }, []);
  return calm;
}

// The coral block that blinks wherever something is live. It stays lit while nothing is.
export function Cursor({ on = true }: { on?: boolean }) {
  const { s } = useTheme();
  const calm = useCalm(), light = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    light.setValue(on ? 1 : 0.35);
    if (!on || calm) return;
    const step = (toValue: number) => [Animated.delay(530), Animated.timing(light, { toValue, duration: 1, useNativeDriver: true })];
    const blink = Animated.loop(Animated.sequence([...step(0), ...step(1)]));
    blink.start();
    return () => blink.stop();
  }, [on, calm]);
  return <Animated.View style={[s.cursor, { opacity: light }]} />;
}

// Content rises into place when a screen opens.
export function Appear({ children, style }: { children: ReactNode; style?: object }) {
  const calm = useCalm(), at = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const rise = Animated.timing(at, { toValue: 1, duration: calm ? 1 : 280, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    rise.start();
    return () => rise.stop();
  }, [calm]);
  return <Animated.View style={[style, { opacity: at, transform: [{ translateY: at.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }]}>{children}</Animated.View>;
}

// Rises from the bottom. Closed by its button, a tap outside, or the phone's Back.
export function Sheet({ title, onClose, children }: { title: string; onClose(): void; children: ReactNode }) {
  const { s } = useTheme();
  const { bottom } = useSafeAreaInsets();
  return <Modal visible transparent animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
    <KeyboardAvoidingView style={s.shade} behavior="padding">
      <Pressable style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }} accessible={false} importantForAccessibility="no" onPress={onClose} />
      <View style={s.sheet} accessibilityViewIsModal>
        <View style={s.sheetHead}><Text style={[s.heading, s.grow]} accessibilityRole="header">{title}</Text><Button label="Close" name="Close" icon="close" iconOnly kind="plain" onPress={onClose} /></View>
        <ScrollView contentContainerStyle={[s.sheetBody, { paddingBottom: bottom + 24 }]} keyboardShouldPersistTaps="handled">{children}</ScrollView>
      </View></KeyboardAvoidingView></Modal>;
}

// Good news leaves by itself; a problem stays until something else happens.
export function Feedback({ text, failed, pending }: { text: string; failed?: boolean; pending?: boolean }) {
  const { s } = useTheme();
  const [old, setOld] = useState('');
  useEffect(() => {
    setOld('');
    if (!text || failed) return;
    const timer = setTimeout(() => setOld(text), text.length > 40 ? 6000 : 2500);
    return () => clearTimeout(timer);
  }, [text, failed]);
  const shown = text && (failed || old !== text) ? text : pending ? 'Sending…' : '';
  return shown ? <Text accessibilityLiveRegion="polite" style={failed ? s.error : s.feedback}>{shown}</Text> : null;
}
