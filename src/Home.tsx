import { useEffect, useRef } from 'react';
import { Image, Pressable, ScrollView, Text, View } from 'react-native';
import { Icon, type IconName } from './icons';
import { useTheme } from './theme';
import { Appear, Button, Feedback } from './ui';
import { keyOf, type Device, type Preview, type SharedSource, type useRelay } from './useRelay';
import { conversationName, WaitingCard, waitingIn } from './Waiting';

export const kindOf = (source: SharedSource): { label: string; icon: IconName } => source.aiWorkspace ? { label: 'AI workspace', icon: 'chat' }
  : source.kind === 'chat' ? { label: source.provider === 'codex' ? 'Codex' : source.provider === 'claude' ? 'Claude Code' : 'AI conversation', icon: 'chat' }
  : source.kind === 'window' ? { label: 'App window', icon: 'window' } : { label: 'Terminal', icon: 'terminal' };
const numbers = ['Nothing is', 'One thing is', 'Two things are', 'Three things are', 'Four things are', 'Five things are', 'Six things are', 'Seven things are', 'Eight things are', 'Nine things are'];

type Props = { relay: ReturnType<typeof useRelay>; devices: Device[] | null; onShare(): void };
export function Home({ relay, devices, onShare }: Props) {
  const { s } = useTheme();
  const { sources, discovering } = relay;
  const waiting = waitingIn(sources);
  // A conversation opened from a workspace is reached through it, unless only the conversation was shared.
  const cards = sources.filter(source => !sources.some(parent => parent.aiWorkspace && parent.id === source.workspaceId && parent.deviceId === source.deviceId));
  const shown = useRef(cards); shown.current = cards;
  const names = cards.map(keyOf).join();
  useEffect(() => {
    const look = () => relay.preview(shown.current.filter(source => !source.aiWorkspace));
    look();
    const timer = setInterval(look, 20_000);
    return () => clearInterval(timer);
  }, [names, relay.features]);
  const online = devices?.filter(device => device.online) ?? [];
  const asleep = !!devices?.length && devices.every(device => device.online === false);
  return <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
    <View style={{ gap: 8 }}><Text style={s.title} accessibilityRole="header">{discovering ? 'Looking for what you share' : `${numbers[waiting.length] ?? `${waiting.length} things are`} waiting for you`}</Text>
      {!discovering && waiting.length === 0 && <Text style={s.hint}>When an assistant asks a question or wants permission, it shows up here.</Text>}
      <Feedback text={relay.notice} failed={relay.failed} /></View>
    {waiting.length > 0 && <View style={{ gap: 14 }}>{waiting.map(({ source, item, key }) => <Appear key={key}><WaitingCard source={source} item={item} respond={relay.respond}>
      <Button kind="plain" label="Read the conversation" onPress={() => relay.select(source)} /></WaitingCard></Appear>)}</View>}
    <View style={{ gap: 14 }}><Text style={s.heading} accessibilityRole="header">Shared now</Text>
      {discovering ? <View style={s.empty}><Text style={s.hint}>Shared conversations, terminals and windows appear here once the connection is up.</Text></View>
        : cards.length === 0 ? <View style={s.empty}><Text style={s.name}>Nothing shared yet</Text>
          <Text style={[s.hint, { marginBottom: 8 }]}>{asleep ? `${devices!.length === 1 ? `${devices![0].name} is offline` : 'All your computers are offline'}. Wake the computer and share from it again.`
            : `Share a conversation, a terminal or a window from ${online.length === 1 ? online[0].name : 'your computer'} and it appears here.`}</Text>
          <Button icon="plus" label="How to share something" onPress={onShare} /></View>
        : cards.map(source => <Appear key={keyOf(source)}><Card source={source} preview={relay.previews[keyOf(source)]}
          needs={waiting.filter(item => item.source === source || (source.aiWorkspace && item.source.workspaceId === source.id && item.source.deviceId === source.deviceId)).length}
          open={sources.filter(child => child.workspaceId === source.id && child.deviceId === source.deviceId)} onOpen={() => relay.select(source)} /></Appear>)}
    </View></ScrollView>;
}

function Card({ source, preview, needs, open, onOpen }: { source: SharedSource; preview?: Preview; needs: number; open: SharedSource[]; onOpen(): void }) {
  const { c, s } = useTheme();
  const kind = kindOf(source), name = source.kind === 'chat' ? conversationName(source) : source.name;
  const says = needs ? `${needs === 1 ? 'One thing needs' : `${needs} things need`} you`
    : source.aiWorkspace ? open.some(child => child.status === 'working') ? 'Working' : open.length ? `${open.length} open conversation${open.length === 1 ? '' : 's'}` : 'Start or continue a conversation'
    : preview?.text || 'Open the conversation';
  const seen = source.kind === 'window' ? preview?.jpeg : preview?.text;
  return <Pressable style={({ pressed }) => [s.card, pressed && s.pressed]} accessibilityRole="button" onPress={onOpen}
    accessibilityLabel={`${name}, ${kind.label} on ${source.deviceName}${source.interactive ? '' : ', watch only'}${source.kind === 'chat' ? `, ${says}` : ''}`}>
    <View style={s.cardText}><Text style={s.name}>{name}</Text>
      <Text style={s.hint}>{kind.label} on {source.deviceName}{source.interactive ? '' : '. Watch only'}</Text></View>
    {source.kind === 'chat' ? <View style={s.thumbChat}><Icon name="chat" color={needs ? c.callText : c.ink} /><Text numberOfLines={2} style={[s.text, s.grow]}>{says}</Text></View>
      : <View style={[s.thumb, !seen && s.thumbMiddle]}>{!seen ? <Icon name={kind.icon} size={36} color={c.output} />
        : source.kind === 'window' ? <Image source={{ uri: `data:image/jpeg;base64,${seen}` }} resizeMode="cover" fadeDuration={0} style={{ width: '100%', height: 150 }} />
        : <Text style={s.thumbText}>{seen.split('\n').slice(-7).join('\n')}</Text>}</View>}
  </Pressable>;
}
