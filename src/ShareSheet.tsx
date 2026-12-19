import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Icon } from './icons';
import { useTheme } from './theme';
import { Choice, Command, Sheet } from './ui';

export type ShareKind = 'ai' | 'terminal' | 'window';
const kinds = [['ai', 'AI workspaces', 'Claude Code and Codex conversations grouped by project', 'chat'], ['terminal', 'Terminal', 'One that is already open, running in tmux', 'terminal'],
  ['window', 'App window', 'Any window on the computer, as a live picture', 'window']] as const;

export function ShareSheet({ start = 'ai', onClose }: { start?: ShareKind; onClose(): void }) {
  const { s } = useTheme();
  const [kind, setKind] = useState<ShareKind>(start);
  const [access, setAccess] = useState<'control' | 'watch'>('control');
  const flag = access === 'control' ? ' --interactive' : '';
  return <Sheet title="Share something" onClose={onClose}>
    <View>{kinds.map(([id, label, text, icon]) => <Pressable key={id} style={[s.pick, kind === id && s.pickOn]} accessibilityRole="radio" accessibilityState={{ checked: kind === id }} onPress={() => setKind(id)}>
      <Icon name={icon} size={24} /><View style={s.grow}><Text style={[s.text, s.strong]}>{label}</Text><Text style={s.hint}>{text}</Text></View></Pressable>)}</View>
    {kind === 'ai' ? <><Text style={s.text}>In VS Code on that computer, open the command palette and run <Text style={s.strong}>Remote Code: Share All AI Workspaces</Text>. Or run this on the computer:</Text>
      <Command>remote-code share --all-ai-workspaces</Command><Text style={s.hint}>Discovered projects appear separately here. To share only one project, run Remote Code: Share Current AI Workspace in VS Code.</Text></>
      : <><Choice label="Access" value={access} onChange={setAccess} options={[['control', 'Allow control'], ['watch', 'Watch only']]} />
        <Text style={s.hint}>{access === 'control' ? 'You can type and tap from here.' : 'You can look, but nothing you do here reaches the computer.'}</Text>
        <Text style={s.text}>Run these on that computer. The first lists what you can share.</Text>
        <Command>{kind === 'terminal' ? 'remote-code panes' : 'remote-code windows'}</Command>
        <Command>{(kind === 'terminal' ? 'remote-code share --pane %0' : 'remote-code share --window WINDOW_ID') + flag}</Command>
        <Text style={s.hint}>{kind === 'terminal' ? 'Replace %0 with the ID from the list. Terminals outside tmux can be shared as an app window.'
          : 'Replace WINDOW_ID with the ID from the list. On Linux with Wayland it is always portal:window, and you pick the window on that computer.'}</Text></>}
  </Sheet>;
}
