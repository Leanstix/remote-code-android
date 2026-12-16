import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { Conversations, Transcript } from './Conversation';
import { Dictate } from './Dictate';
import { kindOf } from './Home';
import { Icon } from './icons';
import { LiveKeys } from './LiveKeys';
import { Settings } from './Settings';
import { Shortcuts } from './Shortcuts';
import { useTheme } from './theme';
import { Button, Choice, Cursor, Feedback, Field, Sheet } from './ui';
import { useDictation } from './useDictation';
import { useFollowing } from './useFollowing';
import { keyOf, type SharedSource, type useRelay } from './useRelay';
import { conversationName } from './Waiting';
import { Controls, WindowView } from './WindowView';

// What survives switching between sources: unsent text for each, and whether the key row is open for each kind.
export type Kept = { drafts: Record<string, string>; keys: Partial<Record<SharedSource['kind'], boolean>> };
type Props = { relay: ReturnType<typeof useRelay>; selected: SharedSource; kept: Kept; onShare(): void };

export function Session({ relay, selected, kept, onShare }: Props) {
  const { c, s } = useTheme();
  const { interactive, ready } = relay;
  const sideways = useWindowDimensions().height < 480;
  const isWindow = selected.kind === 'window', isChat = selected.kind === 'chat', isTerminal = selected.kind === 'terminal';
  const workspace = selected.aiWorkspace ? selected : relay.sources.find(source => source.aiWorkspace && source.id === selected.workspaceId && source.deviceId === selected.deviceId);
  // Replies belong where the conversation is open, so here it can only be watched until it is closed there.
  const elsewhere = isChat ? selected.openIn : undefined;
  const [draft, setDraft] = useState(kept.drafts[keyOf(selected)] ?? '');
  const [enter, setEnter] = useState(true);
  const [keys, setKeys] = useState(kept.keys[selected.kind] ?? (isTerminal && !sideways));
  const [live, setLive] = useState(false);
  const [list, setList] = useState(false);
  const output = useRef<ComponentRef<typeof ScrollView>>(null);
  const following = useFollowing(40);
  const returned = useRef(relay.undelivered);
  useEffect(() => { kept.drafts[keyOf(selected)] = draft; kept.keys[selected.kind] = keys; }, [draft, keys]);
  useEffect(() => {
    if (!relay.undelivered || relay.undelivered === returned.current) return;
    returned.current = relay.undelivered; const { text } = relay.undelivered;
    setLive(false); setDraft(current => current || text);
  }, [relay.undelivered]);
  const follow = () => { if (following.end) output.current?.scrollToEnd({ animated: false }); };

  const state = relay.link !== 'connected' ? 'Reconnecting' : selected.away ? 'Reconnecting' : !ready ? 'Opening' : !interactive || elsewhere ? 'Watch only' : 'Live';
  const feedback = <Feedback text={relay.notice} failed={relay.failed} pending={relay.pending} />;
  const waiting = relay.sources.filter(source => source !== selected && workspace && source.workspaceId === workspace.id && source.waiting?.length).length;
  const bar = <View style={[s.bar, isWindow && sideways && { minHeight: 48, paddingRight: 0, paddingLeft: 0, borderBottomWidth: 0 }]}>
    <Button kind="plain" iconOnly icon="back" label="Back" name="Back to shared list" onPress={relay.clear} />
    <View style={s.grow}><Text style={s.name} numberOfLines={1} accessibilityRole="header">{isChat ? conversationName(selected) : selected.name}</Text>
      <Text style={s.hint} numberOfLines={1}>{selected.away ? `${selected.deviceName} is reconnecting` : `${kindOf(selected).label} on ${selected.deviceName}`}</Text></View>
    {!selected.aiWorkspace && <View style={s.state} accessible accessibilityLiveRegion="polite" accessibilityLabel={state}><Cursor on={ready && !selected.away} />{state !== 'Live' || !(isChat || (isWindow && sideways)) ? <Text style={s.stateText}>{state}</Text> : null}</View>}
    {isChat && selected.status === 'working' && interactive && !elsewhere && <Button iconOnly icon="stop" label="Stop" name="Stop" disabled={relay.pending} onPress={() => relay.command('/stop')} />}
    {workspace && !selected.aiWorkspace && <View><Button iconOnly icon="chat" label="Conversations" name="Conversations" onPress={() => setList(true)} />
      {waiting > 0 && <View style={[s.badge, { left: 32 }]} pointerEvents="none"><Text style={s.badgeText}>{waiting}</Text></View>}</View>}
    {interactive && selected.keepUnlocked !== undefined && <Button iconOnly role="switch" on={selected.keepUnlocked} icon={selected.keepUnlocked ? 'unlock' : 'lock'} label="Keep unlocked" name="Keep computer unlocked"
      hint="Stops it locking itself while this window is shared. Anyone at it can use it." onPress={() => relay.keepUnlocked(!selected.keepUnlocked)} />}
  </View>;
  const thenEnter = isWindow && <Pressable style={[s.state, { minHeight: 46 }]} accessibilityRole="checkbox" accessibilityLabel="Press Enter after typing" accessibilityState={{ checked: enter }} onPress={() => setEnter(value => !value)}>
    <View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', borderColor: enter ? c.brand : c.field, backgroundColor: enter ? c.brand : c.bg }}>{enter && <Icon name="check" size={16} color={c.onBrand} />}</View>
    <Text style={s.hint}>then Enter</Text></Pressable>;
  const dictation = useDictation(relay, text => setDraft(current => `${current.trimEnd()}${current.trim() ? ' ' : ''}${text}`.slice(0, 8000)));
  const speaking = dictation.state === 'starting' || dictation.state === 'recording';
  const composer = <>{!!dictation.problem && <View style={s.row}><Text style={[s.error, s.grow]} accessibilityLiveRegion="assertive">{dictation.problem}</Text>
    <Button kind="plain" iconOnly icon="close" label="Dismiss" name="Dismiss" onPress={dictation.dismiss} /></View>}
    {sideways && thenEnter}<View style={s.composer}>
    <Field multiline style={s.message} value={draft} onChangeText={setDraft} editable={selected.interactive} maxLength={8000} disableFullscreenUI
      autoCapitalize={isChat ? 'sentences' : 'none'} autoCorrect={isChat} spellCheck={isChat} accessibilityLabel={isChat ? 'Message to AI session' : isWindow ? 'Text for application' : 'Message to terminal'}
      placeholder={isChat ? selected.status === 'working' ? 'Add something while it works' : 'Send a follow-up' : isWindow ? 'Type in the window' : 'Type a command or reply'} />
    {!sideways && thenEnter}
    {isChat && selected.interactive && <Dictate relay={relay} source={selected} dictation={dictation} />}
    {/* Finish takes the place of Send while someone speaks, so the message box keeps its width. */}
    {!speaking && <Button kind="main" iconOnly icon="send" label="Send" name="Send" disabled={!interactive || selected.away || relay.pending || !draft.trim()}
      onPress={() => { if (relay.input(draft, isWindow ? enter : true)) setDraft(''); }} />}</View></>;
  const watchOnly = ready && !interactive && <View style={[s.empty, { gap: 12 }]}><View style={{ flexDirection: 'row', gap: 12 }}><Icon name="eye" />
    <Text style={[s.hint, s.grow]}>You can watch this but not type in it. To type, share it again from {selected.deviceName} and allow control.</Text></View>
    <Button label="How to share it" onPress={onShare} /></View>;

  const openElsewhere = ready && elsewhere && <View style={[s.empty, { flexDirection: 'row', gap: 12 }]}><Icon name="eye" />
    <Text style={[s.hint, s.grow]}>This is open in {elsewhere} on {selected.deviceName}, so you can follow it here but not reply. To reply from here, close it there first.</Text></View>;

  if (isChat) return <View style={s.screen}>{bar}
    {selected.aiWorkspace ? <ScrollView contentContainerStyle={[s.page, { gap: 18 }]}>{relay.pending ? <View style={s.entryStep}><Cursor /><Text style={s.hint}>Opening the conversation</Text></View>
      : <Text style={s.hint}>Continue a conversation, or start a new one. It runs in this project on {selected.deviceName}.</Text>}
      {relay.notice ? <Feedback text={relay.notice} failed={relay.failed} /> : null}<Conversations relay={relay} workspace={selected} />{watchOnly}</ScrollView>
      : <Transcript relay={relay} source={selected} composer={<>{feedback}{watchOnly || openElsewhere || <>{composer}<Settings relay={relay} source={selected} /></>}</>} />}
    {list && workspace && <Sheet title="Conversations" onClose={() => setList(false)}><Conversations relay={relay} workspace={workspace} onPick={() => setList(false)} /></Sheet>}
  </View>;

  const keysButton = interactive && <Button icon="keys" label="Keys" on={keys} onPress={() => setKeys(value => !value)} />;
  const typing = <>
    {isTerminal && interactive && <View style={s.row}><Choice label="How to type" value={live ? 'live' : 'message'} onChange={value => setLive(value === 'live')} options={[['message', 'Write, then send'], ['live', 'Type live']]} />{keysButton}</View>}
    {interactive && keys && <Shortcuts terminal={isTerminal} wrap={isWindow && sideways} onKey={relay.pressKey} />}
    {watchOnly || (live && interactive ? <LiveKeys onText={relay.type} onKey={relay.pressKey} /> : composer)}</>;
  if (isWindow) return <View style={s.screen}>{!sideways && bar}
    <WindowView frame={relay.frame} interactive={interactive} sideways={sideways} head={sideways && bar} extra={keysButton} onPointer={relay.pointer} onScroll={relay.scroll} onDrag={relay.drag}>{feedback}{typing}</WindowView></View>;
  return <View style={s.screen}>{bar}
    <ScrollView ref={output} style={s.stage} scrollEventThrottle={100} keyboardShouldPersistTaps="handled" onLayout={follow} onContentSizeChange={follow}
      onScroll={({ nativeEvent: { contentSize, contentOffset, layoutMeasurement } }) => { following.moved(contentOffset.y, contentSize.height, layoutMeasurement.height); }}>
      <ScrollView horizontal><Text style={s.terminal} selectable>{relay.text || (ready ? 'Nothing on this terminal yet.' : 'Waiting for the terminal…')}</Text></ScrollView></ScrollView>
    <Controls>{feedback}{typing}</Controls></View>;
}
