import { useState } from 'react';
import { Text, TextInput, View, Pressable, ScrollView } from 'react-native';
import type { Session } from './api';
import { useRelay } from './useRelay';
import { styles as s } from './theme';

export function Workspace({ session, onLogout }: { session: Session; onLogout: () => void }) {
  const relay = useRelay(session.server, session.token);
  const [draft, setDraft] = useState('');
  const enabled = relay.ready && relay.selected?.interactive && !relay.pending;
  return <View style={s.content}>
    <View style={s.row}><Text style={s.brand}>Remote Code ↗</Text><Pressable accessibilityRole="button" onPress={onLogout}>
      <Text style={s.small}>Sign out</Text></Pressable></View>
    <Text style={s.small}>{relay.status}</Text>
    {relay.selected ? <>
      <Pressable accessibilityRole="button" onPress={relay.clear}><Text style={s.subtitle}>‹ Shared sources</Text></Pressable>
      <Text style={s.heading}>{relay.selected.name}</Text><Text style={s.small}>{relay.selected.deviceName}
        {' · '}{relay.selected.interactive ? 'Interactive' : 'View only'}</Text>
      <ScrollView style={{ flex: 1, backgroundColor: '#0b1210', borderRadius: 12 }}>
        <ScrollView horizontal><Text style={s.terminal} selectable>{relay.text || 'Waiting for output…'}</Text></ScrollView>
      </ScrollView>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {['Up', 'Down', 'Left', 'Right', 'Tab', 'Space', 'Enter', 'Escape', 'C-c'].map(key =>
          <Pressable key={key} style={[s.card, { padding: 10 }, !enabled && s.disabled]} disabled={!enabled}
            accessibilityRole="button" onPress={() => relay.pressKey(key)}><Text style={s.small}>{key === 'C-c' ? 'Interrupt' : key}</Text></Pressable>)}
      </View>
      <View style={s.row}><TextInput style={[s.field, { flex: 1 }]} value={draft} onChangeText={setDraft}
        placeholder="Answer or send a follow-up…" placeholderTextColor="#789080" accessibilityLabel="Message to terminal"
        editable={!!enabled} maxLength={8000} />
        <Pressable style={[s.button, (!enabled || !draft) && s.disabled]} disabled={!enabled || !draft}
          accessibilityRole="button" onPress={() => { if (relay.input(draft)) setDraft(''); }}><Text style={s.buttonText}>Send ↵</Text></Pressable>
      </View><Text style={s.small}>{relay.notice || 'Sending types into the selected terminal and presses Enter.'}</Text>
    </> : <ScrollView contentContainerStyle={{ gap: 12 }}>
      <Text style={s.title}>Shared sources</Text>
      {relay.sources.length === 0 && <View style={s.card}><Text style={s.heading}>Waiting for your workstation</Text>
        <Text style={s.subtitle}>On your computer, select a terminal with remote-code panes, then run remote-code share --pane %0.</Text>
        <Text style={s.small}>Add --interactive to allow remote input. Pair the workstation through the website first.</Text></View>}
      {relay.sources.map(source => <Pressable key={source.deviceId + source.id} style={s.card}
        accessibilityRole="button" onPress={() => relay.select(source)}><Text style={s.heading}>{source.name} →</Text>
        <Text style={s.small}>{source.deviceName} · {source.interactive ? 'Interactive' : 'View only'}</Text></Pressable>)}
    </ScrollView>}
  </View>;
}
