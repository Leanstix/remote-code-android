import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { BackHandler, Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from 'react-native';
import type { Session } from './api';
import { useRelay } from './useRelay';
import { styles as s } from './theme';
import { WindowView } from './WindowView';
import { Shortcuts } from './Shortcuts';

export function Workspace({ session, onLogout }: { session: Session; onLogout: () => void }) {
  const relay = useRelay(session.server, session.token);
  const { selected, interactive } = relay;
  const sideways = useWindowDimensions().height < 480;
  const [draft, setDraft] = useState('');
  const [enter, setEnter] = useState(true);
  const [keys, setKeys] = useState(!sideways);
  const output = useRef<ComponentRef<typeof ScrollView>>(null);
  const following = useRef(true);
  const windowSelected = selected?.kind === 'window', connected = relay.status === 'Connected';
  useEffect(() => { if (relay.undelivered) setDraft(current => current || relay.undelivered!.text); }, [relay.undelivered]);
  useEffect(() => { following.current = true; }, [selected?.id, selected?.deviceId]);
  const chatSelected = selected?.kind === 'chat';
  const workspaceSelected = selected?.aiWorkspace === true;
  const parent = relay.sources.find(source => source.aiWorkspace && source.id === selected?.workspaceId && source.deviceId === selected?.deviceId);
  const viewing = !!selected;
  useEffect(() => {
    if (!viewing) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => { relay.clear(); return true; });
    return () => back.remove();
  }, [viewing]);
  const connection = <View style={s.status}><View style={[s.dot, !connected && s.dotOffline]} /><Text style={s.small}>{relay.status}</Text></View>;

  if (!selected) return <ScrollView contentContainerStyle={s.list}>
    <View style={s.row}><View><Text style={s.brand}>Remote Code</Text>{connection}</View>
      <Pressable style={s.chip} accessibilityRole="button" onPress={onLogout}><Text style={s.chipText}>Sign out</Text></Pressable></View>
    {relay.notice ? <Text style={relay.failed ? s.failure : s.small}>{relay.notice}</Text> : null}
    <Text style={s.title}>Shared now</Text>
    {relay.sources.length === 0 && <View style={s.card}>
      <Text style={s.heading}>{relay.discovering ? connected ? 'Finding shared sessions…' : 'Connecting to your shared sessions…' : 'Nothing shared yet'}</Text>
      <Text style={s.subtitle}>{relay.discovering ? 'Your shared AI sessions, terminals and windows will appear here automatically when connected.' : 'Anything shared from a computer linked to this account appears here automatically. No extra phone setup is needed.'}</Text>
    </View>}
    {relay.sources.map(source => <Pressable key={source.deviceId + source.id} style={({ pressed }) => [s.card, pressed && s.active]}
      accessibilityRole="button" onPress={() => relay.select(source)}><Text style={s.heading}>{source.name}</Text>
      <Text style={s.small}>{source.deviceName} · {source.aiWorkspace ? 'AI workspace' : source.kind === 'window' ? 'Window' : source.kind === 'chat' ? 'AI session' : 'Terminal'}{source.interactive ? '' : ' · View only'}</Text></Pressable>)}
  </ScrollView>;

  return <View style={s.session}>
    <View style={[s.bar, sideways && s.barSideways]}>
      <Pressable style={s.back} accessibilityRole="button" accessibilityLabel="Back to shared list" onPress={relay.clear}><Text style={s.backText}>‹</Text></Pressable>
      <View style={s.name}><Text style={s.sessionName} numberOfLines={1}>{selected.name}</Text>
        {!sideways || !relay.ready ? <Text style={s.small} numberOfLines={1}>{selected.deviceName}{' · '}{!relay.ready ? connected ? 'Opening…' : relay.status : interactive ? selected.keepUnlocked ? 'Live · Stays unlocked' : 'Live' : 'Live · View only'}</Text> : null}</View>
      {parent && <Pressable style={s.chip} accessibilityRole="button" onPress={() => relay.select(parent)}><Text style={s.chipText}>AI workspace</Text></Pressable>}
      {interactive && selected.keepUnlocked !== undefined && <Pressable style={[s.chip, selected.keepUnlocked && s.active]} accessibilityRole="switch"
        accessibilityLabel="Keep computer unlocked" accessibilityHint="Stops it locking itself while this window is shared. Anyone at it can use it."
        accessibilityState={{ checked: selected.keepUnlocked }} onPress={() => relay.keepUnlocked(!selected.keepUnlocked)}>
        <Text style={s.chipText}>{selected.keepUnlocked ? '🔓' : '🔒'}</Text></Pressable>}
      {interactive && !chatSelected && <Pressable style={[s.chip, keys && s.active]} accessibilityRole="button" accessibilityState={{ selected: keys }} onPress={() => setKeys(value => !value)}>
        <Text style={s.chipText}>Keys</Text></Pressable>}
    </View>
    {workspaceSelected ? <ScrollView contentContainerStyle={s.list}>
      <Text style={s.subtitle}>{relay.text || 'Loading conversations…'}</Text>
      {(['claude', 'codex'] as const).map(provider => <Pressable key={provider} style={[s.button, (!interactive || relay.pending) && s.disabled]}
        accessibilityRole="button" disabled={!interactive || relay.pending} onPress={() => relay.manage('/new ' + provider)}>
        <Text style={s.buttonText}>New {provider === 'claude' ? 'Claude Code' : 'Codex'}</Text></Pressable>)}
      <Pressable style={s.chip} accessibilityRole="button" disabled={!interactive || relay.pending} onPress={() => relay.manage('/refresh')}><Text style={s.chipText}>Refresh conversations</Text></Pressable>
      <Text style={s.heading}>Continue a conversation</Text>
      {relay.sessions.map(session => <Pressable key={session.provider + session.id} style={s.card} accessibilityRole="button" disabled={!interactive || relay.pending}
        onPress={() => relay.manage(`/open ${session.provider} ${session.id}`)}><Text style={s.heading}>{session.name}</Text>
        <Text style={s.small}>{session.provider === 'claude' ? 'Claude Code' : 'Codex'}</Text></Pressable>)}
      {relay.sources.filter(source => source.workspaceId === selected.id && source.deviceId === selected.deviceId).map(source => <View key={source.id} style={s.card}>
        <Pressable accessibilityRole="button" onPress={() => relay.select(source)}><Text style={s.heading}>{source.name}</Text></Pressable>
        <Pressable accessibilityRole="button" disabled={!interactive || relay.pending} onPress={() => relay.manage('/close ' + source.id)}><Text style={s.chipText}>Close share</Text></Pressable>
      </View>)}
    </ScrollView> : windowSelected ? <WindowView key={selected.deviceId + selected.id} frame={relay.frame} interactive={interactive} sideways={sideways}
      onPointer={relay.pointer} onScroll={relay.scroll} onDrag={relay.drag} />
      : <ScrollView ref={output} style={s.stage} scrollEventThrottle={100} keyboardShouldPersistTaps="handled"
        onScroll={({ nativeEvent: { contentSize, contentOffset, layoutMeasurement } }) => { following.current = contentSize.height - contentOffset.y - layoutMeasurement.height < 40; }}
        onContentSizeChange={() => { if (following.current) output.current?.scrollToEnd({ animated: false }); }}>
        {chatSelected ? <Text style={s.terminal} selectable>{relay.text || 'Waiting for conversation…'}</Text>
          : <ScrollView horizontal><Text style={s.terminal} selectable>{relay.text || 'Waiting for terminal output…'}</Text></ScrollView>}
      </ScrollView>}
    {relay.notice ? <Text accessibilityLiveRegion="polite" style={relay.failed ? s.failure : s.delivered}>{relay.notice}</Text> : null}
    {interactive && !chatSelected && keys && <Shortcuts terminal={!windowSelected} onKey={relay.pressKey} />}
    {workspaceSelected ? null : relay.ready && !interactive ? <Text style={s.viewOnly}>View only. Share it again with --interactive to type and tap.</Text>
      : <View style={s.composer}>
        <TextInput multiline autoCorrect={false} autoCapitalize="none" spellCheck={false} style={s.message} value={draft} onChangeText={setDraft}
          placeholder={chatSelected ? 'Send a follow-up, /new or /stop…' : windowSelected ? 'Type into the window…' : 'Write a message…'} placeholderTextColor="#789080" accessibilityLabel="Message to shared application"
          editable={interactive} maxLength={8000} />
        {windowSelected && <Pressable style={[s.enter, enter && s.active]} accessibilityRole="switch" accessibilityLabel="Press Enter after typing"
          accessibilityState={{ checked: enter }} onPress={() => setEnter(value => !value)}><Text style={s.chipText}>{enter ? 'then ↵' : 'no ↵'}</Text></Pressable>}
        <Pressable style={[s.send, (!interactive || relay.pending || !draft) && s.disabled]} disabled={!interactive || relay.pending || !draft}
          accessibilityRole="button" onPress={() => { if (relay.input(draft, windowSelected ? enter : true)) setDraft(''); }}><Text style={s.buttonText}>Send</Text></Pressable>
      </View>}
  </View>;
}
