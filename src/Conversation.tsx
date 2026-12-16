import { memo, useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { Icon } from './icons';
import { withTables, type Table } from './table';
import { useTheme, type Styles } from './theme';
import { Button, Cursor } from './ui';
import { useFollowing } from './useFollowing';
import { keyOf, type Entry, type SharedSource, type useRelay } from './useRelay';
import { conversationName, WaitingCard, whereabouts } from './Waiting';

type Relay = ReturnType<typeof useRelay>;
const maker = (provider?: string) => provider === 'codex' ? 'Codex' : 'Claude Code';

// Conversations already open in this workspace, then the saved ones it can continue.
export function Conversations({ relay, workspace, onPick }: { relay: Relay; workspace: SharedSource; onPick?(): void }) {
  const { c, s } = useTheme();
  const open = relay.sources.filter(source => source.workspaceId === workspace.id && source.deviceId === workspace.deviceId);
  const known = relay.sessions[keyOf(workspace)];
  const saved = (known ?? []).filter(session => !open.some(source => source.provider === session.provider && source.sessionId === session.id));
  const idle = workspace.interactive && !relay.pending;
  const manage = (command: string) => { relay.manage(workspace, command); onPick?.(); };
  return <View style={{ gap: 24 }}>
    <View style={s.row}><Button grow icon="plus" label="New Claude Code" disabled={!idle} onPress={() => manage('/new claude')} />
      <Button grow icon="plus" label="New Codex" disabled={!idle} onPress={() => manage('/new codex')} /></View>
    {open.length > 0 && <View style={{ gap: 4 }}><Text style={s.heading} accessibilityRole="header">Open</Text>{open.map(source => {
      const current = !!relay.selected && keyOf(relay.selected) === keyOf(source);
      return <View key={source.id} style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Pressable style={({ pressed }) => [s.pick, s.grow, (current || pressed) && s.pickOn]} accessibilityRole="button" accessibilityState={{ selected: current }} onPress={() => { relay.select(source); onPick?.(); }}>
          <View style={s.grow}><Text style={[s.text, s.strong]}>{conversationName(source)}</Text><Text style={s.hint}>{maker(source.provider)}{source.openIn && ` · Open in ${source.openIn}`}</Text></View>
          {source.waiting?.length ? <Text style={s.tag}>Needs you</Text> : source.status === 'working' ? <Text style={s.hint}>Working</Text> : null}</Pressable>
        <Button kind="plain" iconOnly icon="close" label="Close" name={`Close ${conversationName(source)}`} hint="Stops sharing this conversation. It stays saved on the computer."
          disabled={!idle} onPress={() => relay.manage(workspace, '/close ' + source.id)} /></View>;
    })}</View>}
    <View style={{ gap: 4 }}><View style={s.split}><Text style={[s.heading, s.grow]} accessibilityRole="header">Saved on {workspace.deviceName}</Text>
      <Button kind="plain" iconOnly icon="refresh" label="Refresh" name="Refresh conversations" disabled={!idle} onPress={() => relay.manage(workspace, '/refresh')} /></View>
      {saved.map(session => <Pressable key={session.provider + session.id} style={({ pressed }) => [s.pick, pressed && s.pickOn, !idle && s.off]} accessibilityRole="button" disabled={!idle}
        onPress={() => manage(`/open ${session.provider} ${session.id}`)}><View style={s.grow}><Text style={[s.text, s.strong]}>{session.name}</Text><Text style={s.hint}>{[maker(session.provider), whereabouts(session)].filter(Boolean).join(' · ')}</Text></View>
        <Icon name="back" size={18} color={c.mute} turn /></Pressable>)}
      {saved.length === 0 && <Text style={s.hint}>{known ? 'No other conversations in this project yet.' : 'Looking for conversations…'}</Text>}</View>
  </View>;
}

export function Transcript({ relay, source, composer }: { relay: Relay; source: SharedSource; composer: ReactNode }) {
  const { s } = useTheme();
  const room = useWindowDimensions().height;
  const log = useRef<ComponentRef<typeof ScrollView>>(null), following = useFollowing(60);
  useEffect(() => { following.start(); }, [source.id, source.deviceId]);
  // The newest message is at the bottom; stop following only while the reader has scrolled up.
  const follow = () => { if (following.end) log.current?.scrollToEnd({ animated: false }); };
  const working = source.status === 'working' && !source.waiting?.length;
  const empty = relay.ready && (relay.messages ? relay.messages.length === 0 : !relay.text);
  return <View style={s.screen}>
    <ScrollView ref={log} contentContainerStyle={s.log} scrollEventThrottle={100} keyboardShouldPersistTaps="handled" onLayout={follow} onContentSizeChange={follow}
      onScroll={({ nativeEvent: { contentSize, contentOffset, layoutMeasurement } }) => { following.moved(contentOffset.y, contentSize.height, layoutMeasurement.height); }}>
      {relay.messages ? relay.messages.map((entry, index) => <Line key={index} entry={entry} />) : relay.text ? <Text selectable style={s.text}>{relay.text}</Text> : null}
      {!relay.ready && !relay.messages && !relay.text && <Text style={s.hint}>Opening the conversation…</Text>}
      {empty && <Text style={s.hint}>Say what you want done. The assistant works on {source.deviceName} and answers here.</Text>}
      {working && <View style={s.entryStep}><Cursor /><Text style={s.hint}>Working</Text></View>}
    </ScrollView>
    <View style={s.dock}>
      {!!source.waiting?.length && <ScrollView style={{ flexGrow: 0, maxHeight: room * 0.55 }} contentContainerStyle={{ gap: 10 }} keyboardShouldPersistTaps="handled">{source.waiting.map(item =>
        <WaitingCard key={item.id} source={source} item={item} respond={relay.respond} inside />)}</ScrollView>}
      {composer}</View>
  </View>;
}

// The whole conversation arrives again on every change, so lines that stayed the same are not drawn again.
const Line = memo(function Line({ entry }: { entry: Entry }) {
  const { c, s } = useTheme();
  const [open, setOpen] = useState(false);
  if (entry.who === 'you') return <View style={s.you}><Text selectable style={s.text}>{entry.text}</Text></View>;
  if (entry.who === 'assistant') return <Reply>{entry.text}</Reply>;
  const step = <><Icon name="check" size={18} color={c.mute} /><Text style={[s.hint, { flexShrink: 1 }]}>{entry.text}</Text></>;
  if (!entry.detail) return <View style={s.entryStep}>{step}</View>;
  return <View style={{ gap: 8 }}>
    <Pressable style={s.entryStep} hitSlop={6} accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(value => !value)}>{step}<Icon name={open ? 'minus' : 'down'} size={18} color={c.mute} /></Pressable>
    {open && <ScrollView horizontal style={s.code}><Text selectable style={s.commandText}>{entry.detail.split('\n').map((line, index) =>
      <Text key={index} style={/^\+(?!\+\+)/.test(line) ? s.added : /^-(?!--)/.test(line) ? s.removed : undefined}>{(index ? '\n' : '') + line}</Text>)}</Text></ScrollView>}
  </View>;
}, (before, after) => before.entry.who === after.entry.who && before.entry.text === after.entry.text && before.entry.detail === after.entry.detail);

// Shows the parts of Markdown assistants use most. Everything else stays as it was written.
function Reply({ children }: { children: string }) {
  const { s } = useTheme();
  return <View style={{ gap: 14 }}>{children.split(/^(```[^\n]*\n[\s\S]*?(?:\n```[ \t]*$|$(?![\s\S])))/m).map((part, index) => {
    if (part.startsWith('```')) return <ScrollView key={index} horizontal style={s.code}><Text selectable style={s.commandText}>{part.replace(/^```[^\n]*\n/, '').replace(/\n?```[ \t]*$/, '')}</Text></ScrollView>;
    return withTables(part).map((piece, at) => {
      if (typeof piece !== 'string') return <Grid key={`${index} ${at}`} table={piece} />;
      const text = piece.replace(/^\n+|\n+$/g, '');
      return text ? <Text key={`${index} ${at}`} selectable style={s.text}>{styled(text, s)}</Text> : null;
    });
  })}</View>;
}
const styled = (text: string, s: Styles) => text.split(/(`[^`\n]+`|\*\*[^*\n]+\*\*|^#{1,6} [^\n]+)/m).map((piece, at) => /^`.+`$/.test(piece) ? <Text key={at} style={s.inlineCode}>{piece.slice(1, -1)}</Text>
  : /^\*\*.+\*\*$/.test(piece) ? <Text key={at} style={s.strong}>{piece.slice(2, -2)}</Text> : /^#{1,6} /.test(piece) ? <Text key={at} style={s.strong}>{piece.replace(/^#+ /, '')}</Text> : piece);

// Android lays out no tables, so the widths are worked out from the letters: as wide as the text where that fits, narrower
// where it does not, but never so far that sentences become a tower of words. Then the table scrolls sideways.
export function columns({ lines, words }: Pick<Table, 'lines' | 'words'>, room: number, letter: number) {
  const wide = (letters: number) => Math.ceil(Math.max(3, letters) * letter) + 26, sum = (all: number[]) => all.reduce((total, one) => total + one, 0);
  const full = lines.map(line => wide(Math.min(line, 40))), least = lines.map((line, at) => wide(Math.max(Math.min(line, 14), Math.min(words[at], 30))));
  const share = Math.max(0, Math.min(1, (room - sum(least)) / Math.max(1, sum(full) - sum(least))));
  return least.map((width, at) => Math.floor(width + (full[at] - width) * share));
}
function Grid({ table }: { table: Table }) {
  const { s } = useTheme(), { width, fontScale } = useWindowDimensions();
  const widths = columns(table, Math.min(width, 760) - 38, 8.4 * (fontScale || 1));
  // Spare room is shared the same way in every row, so the columns stay straight.
  const row = (cells: string[], style: object, text: object) => cells.map((cell, at) => <View key={at} style={[s.cell, { flexBasis: widths[at], flexGrow: widths[at] }, style]}>
    <Text selectable style={[s.cellText, { textAlign: table.align[at] }, text]}>{styled(cell, s)}</Text></View>);
  return <ScrollView horizontal style={s.table} contentContainerStyle={{ minWidth: '100%' }}><View style={{ flexGrow: 1, width: widths.reduce((sum, one) => sum + one, 0) }}>
    <View style={[s.tableRow, s.tableHead]}>{row(table.head, { justifyContent: 'flex-end' }, s.strong)}</View>
    {table.rows.map((cells, index) => <View key={index} style={[s.tableRow, s.tableLine]}>{row(cells, {}, {})}</View>)}</View></ScrollView>;
}
