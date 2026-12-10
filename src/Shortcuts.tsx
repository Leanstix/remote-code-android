import { useState } from 'react';
import { Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { styles as s } from './theme';
const modifiers = [['Primary', 'Ctrl / ⌘'], ['Control', 'Ctrl'], ['Alt', 'Alt'], ['Shift', 'Shift'], ['Meta', '⌘ / Win']];
const special = ['Enter', 'Escape', 'Tab', 'Space', 'Backspace', 'Delete', 'Insert', 'Home', 'End', 'PageUp', 'PageDown',
  ...Array.from({length:12}, (_, index) => `F${index + 1}`)];
const quick = [['Select all', 'A'], ['Copy', 'C'], ['Paste', 'V'], ['Undo', 'Z'], ['Save', 'S'], ['Find', 'F']];
export function Shortcuts({enabled, onKey}:{enabled:boolean;onKey(key:string,modifiers?:string[]):void}) {
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState('A');
  const [selected, setSelected] = useState(['Primary']);
  const valid = /^[A-Z0-9]$/.test(key) || special.includes(key);
  function send(key:string, mods:string[]) { onKey(key, mods); setOpen(false); }
  return <>
    <Pressable disabled={!enabled} accessibilityRole="button" onPress={() => setOpen(true)} style={!enabled && s.disabled}>
      <Text style={s.subtitle}>Keyboard shortcuts</Text>
    </Pressable>
    <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>
      <ScrollView style={s.content} contentContainerStyle={{gap:16,paddingBottom:40}} keyboardShouldPersistTaps="handled">
        <Text style={s.heading}>Keyboard shortcuts</Text>
        <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>{quick.map(([label,key]) =>
          <Pressable key={label} style={s.card} disabled={!enabled} accessibilityRole="button" onPress={() => send(key,['Primary'])}>
            <Text style={s.small}>{label}</Text></Pressable>)}
          <Pressable style={s.card} disabled={!enabled} accessibilityRole="button" onPress={() => send('P',['Primary','Shift'])}>
            <Text style={s.small}>Command palette</Text></Pressable>
        </View>
        <Text style={s.small}>Letter or number</Text>
        <TextInput style={s.field} value={key} onChangeText={value => setKey(value.toUpperCase())} maxLength={1}
          autoCapitalize="characters" autoCorrect={false} accessibilityLabel="Shortcut key" />
        <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>{special.map(value =>
          <Pressable key={value} style={[s.card,key === value && {borderColor:'#76e8a1'}]} accessibilityRole="button"
            accessibilityState={{selected:key===value}} onPress={() => setKey(value)}><Text style={s.small}>{value}</Text></Pressable>)}</View>
        <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>{modifiers.map(([value,label]) =>
          <Pressable key={value} style={[s.card,selected.includes(value) && {borderColor:'#76e8a1'}]} accessibilityRole="checkbox"
            accessibilityState={{checked:selected.includes(value)}} onPress={() => setSelected(current => current.includes(value)
              ? current.filter(item => item !== value) : [...current,value])}><Text style={s.small}>{label}</Text></Pressable>)}</View>
        <Pressable style={[s.button,(!valid || !enabled) && s.disabled]} disabled={!valid || !enabled} accessibilityRole="button"
          onPress={() => send(key, selected)}><Text style={s.buttonText}>Send shortcut</Text></Pressable>
        <Pressable accessibilityRole="button" onPress={() => setOpen(false)}><Text style={s.subtitle}>Close</Text></Pressable>
      </ScrollView>
    </Modal>
  </>;
}
