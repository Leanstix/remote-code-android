import { useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { fonts, useTheme } from './theme';
import { Field } from './ui';

type Props = { onText(text: string): void; onKey(key: string, modifiers?: string[]): void };
// Phone keyboards report words and corrections instead of keys, so the field keeps what was typed
// and only the difference is sent: added letters as text, removed ones as Backspace.
export function LiveKeys({ onText, onKey }: Props) {
  const { s } = useTheme();
  const sent = useRef('');
  const [shown, setShown] = useState('');
  const keep = (value: string) => { sent.current = value; setShown(value); };
  function change(value: string) {
    const before = [...sent.current], after = [...value];
    let same = 0;
    while (same < before.length && same < after.length && before[same] === after[same]) same++;
    for (let index = same; index < before.length; index++) onKey('Backspace');
    if (after.length > same) onText(after.slice(same).join(''));
    keep(value);
  }
  return <View style={{ gap: 6 }}><Text style={s.hint}>Each key goes straight to the terminal.</Text>
    {/* Android only leaves suggestions and corrections off for this kind of field. */}
    <Field style={{ fontFamily: fonts.mono }} accessibilityLabel="Type live" autoFocus value={shown} onChangeText={change} keyboardType="visible-password" autoComplete="off" autoCapitalize="none" autoCorrect={false}
      spellCheck={false} disableFullscreenUI submitBehavior="submit" onSubmitEditing={() => { keep(''); onKey('Enter'); }}
      onKeyPress={({ nativeEvent }) => { if (nativeEvent.key === 'Backspace' && !sent.current) onKey('Backspace'); }} /></View>;
}
