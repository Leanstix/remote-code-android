import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useTheme } from './theme';
import { Button, Field, Sheet } from './ui';

const special = ['Enter', 'Escape', 'Tab', 'Space', 'Backspace', 'Delete', 'Insert', 'Home', 'End', 'PageUp', 'PageDown', 'Up', 'Down', 'Left', 'Right',
  ...Array.from({ length: 12 }, (_, index) => `F${index + 1}`)];
const names: Record<string, string> = { Escape: 'Esc', PageUp: 'Page Up', PageDown: 'Page Down', Up: '↑', Down: '↓', Left: '←', Right: '→' };
const modifierLabels = [['Primary', 'Ctrl / ⌘'], ['Control', 'Ctrl'], ['Alt', 'Alt'], ['Shift', 'Shift'], ['Meta', '⌘ / Win']];
const navigation = [['Enter', 'Enter'], ['Escape', 'Esc'], ['Up', '↑'], ['Down', '↓'], ['Left', '←'], ['Right', '→'], ['Tab', 'Tab'], ['Space', 'Space'], ['Backspace', '⌫']];
const quick: [string, string, string[]][] = [['Select all', 'A', ['Primary']], ['Copy', 'C', ['Primary']], ['Paste', 'V', ['Primary']],
  ['Undo', 'Z', ['Primary']], ['Save', 'S', ['Primary']], ['Find', 'F', ['Primary']], ['Command palette', 'P', ['Primary', 'Shift']]];

type Props = { terminal: boolean; wrap?: boolean; onKey(key: string, modifiers?: string[]): void };
export function Shortcuts({ terminal, wrap, onKey }: Props) {
  const { s } = useTheme();
  const [custom, setCustom] = useState(false);
  const keys = <>{navigation.map(([value, label]) => <Button key={value} label={label} name={value} onPress={() => onKey(value)} />)}
    <Button label="Ctrl+C" name={terminal ? 'Interrupt' : 'Ctrl+C'} onPress={() => onKey('C-c')} />
    {!terminal && quick.map(([label, value, held]) => <Button key={label} label={label} onPress={() => onKey(value, held)} />)}
    <Button icon="keys" label="More keys" onPress={() => setCustom(true)} /></>;
  return <>
    {/* Taps must reach the keys while the phone keyboard is open. */}
    {wrap ? <View style={s.row}>{keys}</View> : <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={s.keyRow}>{keys}</ScrollView>}
    {custom && <Combination onKey={onKey} onClose={() => setCustom(false)} />}
  </>;
}

function Combination({ onKey, onClose }: { onKey: Props['onKey']; onClose(): void }) {
  const { s } = useTheme();
  const [key, setKey] = useState('P');
  const [modifiers, setModifiers] = useState(['Primary', 'Shift']);
  const toggle = (value: string) => setModifiers(current => current.includes(value) ? current.filter(item => item !== value) : [...current, value]);
  const said = [...modifierLabels.filter(([value]) => modifiers.includes(value)).map(([, label]) => label), names[key] ?? key].join(' + ');
  return <Sheet title="Send a key combination" onClose={onClose}>
    <View style={{ gap: 8 }}><Text style={s.label}>Hold</Text><View style={s.row}>{modifierLabels.map(([value, label]) =>
      <Button key={value} role="checkbox" label={label} on={modifiers.includes(value)} onPress={() => toggle(value)} />)}</View></View>
    <View><Text style={s.label}>Then press a letter or number</Text>
      {/* Typing over the current letter leaves two; the newest one counts. */}
      <Field style={{ width: 76, textAlign: 'center', fontSize: 20 }} accessibilityLabel="Shortcut key" autoCapitalize="characters" autoCorrect={false} selectTextOnFocus value={key.length === 1 ? key : ''}
        onChangeText={value => { const typed = value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(-1); if (typed) setKey(typed); }} /></View>
    <View style={{ gap: 8 }}><Text style={s.label}>Or another key</Text><View style={s.row}>{special.map(value =>
      <Button key={value} label={names[value] ?? value} name={`Key ${value}`} on={key === value} onPress={() => setKey(value)} />)}</View></View>
    <Button kind="main" label={`Send ${said}`} onPress={() => { onKey(key, modifierLabels.map(([value]) => value).filter(value => modifiers.includes(value))); onClose(); }} />
  </Sheet>;
}
