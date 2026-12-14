import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Icon } from './icons';
import { useTheme } from './theme';
import { Sheet } from './ui';
import type { Setting, SharedSource, useRelay } from './useRelay';

const about = {
  permissions: { icon: 'shield', name: 'Permissions', title: 'What it may do without asking' },
  model: { icon: 'chip', name: 'Model', title: 'Model' },
  effort: { icon: 'depth', name: 'Reasoning', title: 'How deeply it thinks' },
} as const;
const chosen = (setting: Setting) => setting.options.find(option => option.value === setting.value)?.label;

// What the assistant may do, which model it uses and how deeply it thinks. Computers that cannot change these do not list them.
export function Settings({ relay, source }: { relay: ReturnType<typeof useRelay>; source: SharedSource }) {
  const { c, s } = useTheme();
  const [open, setOpen] = useState<Setting['id'] | null>(null);
  if (!relay.interactive || !source.settings?.length) return null;
  const shown = source.settings.find(setting => setting.id === open), later = source.provider === 'codex';
  const pick = (setting: Setting, option: Setting['options'][number]) => {
    if (option.value !== setting.value && !relay.command(`/set ${setting.id} ${option.value}`, `${about[setting.id].name}: ${option.label}${later ? ', from its next response' : ''}.`)) return;
    setOpen(null);
  };
  const note = `${later ? 'Used from its next response. ' : ''}${source.deviceName} remembers this for the project.`;
  return <View style={s.settings}>
    {source.settings.map(setting => { const { icon, name } = about[setting.id], label = chosen(setting);
      return <Pressable key={setting.id} style={({ pressed }) => [s.setting, pressed && s.pressed]} accessibilityRole="button" accessibilityLabel={`${name}: ${label ?? 'set on the computer'}`} onPress={() => setOpen(setting.id)}>
        <Icon name={icon} size={18} color={c.mute} /><Text style={s.settingText} numberOfLines={1}>{label ?? name}</Text></Pressable>; })}
    {shown && <Sheet title={about[shown.id].title} onClose={() => setOpen(null)}>
      <View>{shown.options.map(option => <Pressable key={option.value} style={({ pressed }) => [s.pick, (pressed || option.value === shown.value) && s.pickOn, relay.pending && s.off]}
        accessibilityRole="radio" accessibilityLabel={option.label} accessibilityHint={option.about} accessibilityState={{ checked: option.value === shown.value, disabled: relay.pending }} disabled={relay.pending} onPress={() => pick(shown, option)}>
        <View style={s.grow}><Text style={[s.text, s.strong]}>{option.label}</Text>{option.about ? <Text style={s.hint}>{option.about}</Text> : null}</View>
        {option.value === shown.value && <Icon name="check" />}</Pressable>)}</View>
      <Text style={s.hint}>{note}</Text></Sheet>}
  </View>;
}
