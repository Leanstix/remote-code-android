import { useState } from 'react';
import { Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { styles as s } from './theme';
const modifiers = [['Primary', 'Ctrl / ⌘'], ['Control', 'Ctrl'], ['Alt', 'Alt'], ['Shift', 'Shift'], ['Meta', '⌘ / Win']];
const special = ['Enter', 'Escape', 'Tab', 'Space', 'Backspace', 'Delete', 'Insert', 'Home', 'End', 'PageUp', 'PageDown',
  ...Array.from({length:12}, (_, index) => `F${index + 1}`)];
const navigation = [['Enter', 'Enter ↵'], ['Escape', 'Esc'], ['Up', '↑'], ['Down', '↓'], ['Tab', 'Tab'], ['Left', '←'], ['Right', '→'], ['Space', 'Space']];
const quick: [string, string, string[]][] = [['Select all', 'A', ['Primary']], ['Copy', 'C', ['Primary']], ['Paste', 'V', ['Primary']],
  ['Undo', 'Z', ['Primary']], ['Save', 'S', ['Primary']], ['Find', 'F', ['Primary']], ['Command palette', 'P', ['Primary', 'Shift']]];

type Props = { terminal: boolean; onKey(key: string, modifiers?: string[]): void };
export function Shortcuts({ terminal, onKey }: Props) {
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState('A');
  const [selected, setSelected] = useState(['Primary']);
  const valid = /^[A-Z0-9]$/.test(key) || special.includes(key);
  const button = (name: string, label: string, press: () => void) =>
    <Pressable key={name} style={({ pressed }) => [s.key, pressed && s.active]} accessibilityRole="button" accessibilityLabel={name} onPress={press}>
      <Text style={s.keyText}>{label}</Text></Pressable>;
  return <>
    {/* Taps must reach the keys while the phone keyboard is open. */}
    <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} style={s.keys} contentContainerStyle={s.keyRow}>
      {navigation.map(([value, label]) => button(value, label, () => onKey(value)))}
      {button(terminal ? 'Interrupt' : 'Ctrl+C', terminal ? 'Interrupt' : 'Ctrl+C', () => onKey('C-c'))}
      {!terminal && quick.map(([label, value, held]) => button(label, label, () => onKey(value, held)))}
      {button('Other keys', 'Other keys…', () => setOpen(true))}
    </ScrollView>
    <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>
      <ScrollView style={s.screen} contentContainerStyle={s.form} keyboardShouldPersistTaps="handled">
        <Text style={s.heading}>Send a key combination</Text>
        <Text style={s.subtitle}>Hold</Text>
        <View style={s.wrap}>{modifiers.map(([value, label]) =>
          <Pressable key={value} style={[s.key, selected.includes(value) && s.active]} accessibilityRole="checkbox"
            accessibilityState={{checked:selected.includes(value)}} onPress={() => setSelected(current => current.includes(value)
              ? current.filter(item => item !== value) : [...current,value])}><Text style={s.keyText}>{label}</Text></Pressable>)}</View>
        <Text style={s.subtitle}>Press a letter or number</Text>
        <TextInput style={s.field} value={key.length === 1 ? key : ''} onChangeText={value => setKey(value.toUpperCase())} maxLength={1}
          autoCapitalize="characters" autoCorrect={false} accessibilityLabel="Shortcut key" />
        <Text style={s.subtitle}>Or another key</Text>
        <View style={s.wrap}>{special.map(value =>
          <Pressable key={value} style={[s.key, key === value && s.active]} accessibilityRole="button"
            accessibilityState={{selected:key===value}} onPress={() => setKey(value)}><Text style={s.keyText}>{value}</Text></Pressable>)}</View>
        <Pressable style={[s.button,!valid && s.disabled]} disabled={!valid} accessibilityRole="button"
          onPress={() => { onKey(key, selected); setOpen(false); }}><Text style={s.buttonText}>Send shortcut</Text></Pressable>
        <Pressable style={s.quiet} accessibilityRole="button" onPress={() => setOpen(false)}><Text style={s.subtitle}>Close</Text></Pressable>
      </ScrollView>
    </Modal>
  </>;
}
