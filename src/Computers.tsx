import { useCallback, useEffect, useState } from 'react';
import { ScrollView, Share, Text, View } from 'react-native';
import { api, type Session } from './api';
import { Icon } from './icons';
import { useTheme } from './theme';
import { Button, Command, Feedback, Field } from './ui';
import type { Device, SharedSource } from './useRelay';

export function useComputers({ server, token }: Session) {
  const [devices, setDevices] = useState<Device[] | null>(null);
  const [error, setError] = useState('');
  const call = <T,>(path: string, body?: object, method?: string) => api<T>(server, path, body, token, undefined, method);
  const refresh = useCallback(async () => {
    try { setDevices((await call<{ devices: Device[] }>('/devices')).devices); setError(''); } catch (error) { setError((error as Error).message); }
  }, [server, token]);
  useEffect(() => { void refresh(); }, [refresh]);
  return { devices, setDevices, error, refresh,
    async approve(code: string, name: string) {
      const { device } = await call<{ device: Device }>('/pairings/approve', { code, ...(name ? { name } : {}) });
      await refresh(); return device;
    },
    async rename(id: string, name: string) { await call(`/devices/${id}`, { name }, 'PATCH'); await refresh(); },
    async remove(id: string) { await call(`/devices/${id}`, undefined, 'DELETE'); await refresh(); } };
}
export type Computers = ReturnType<typeof useComputers>;

export function lastSeen(time: number, now = Date.now()) {
  const minutes = Math.max(0, Math.round((now - time) / 60_000));
  const ago = (count: number, unit: string) => `${count} ${unit}${count === 1 ? '' : 's'} ago`;
  if (minutes < 1) return 'Last online just now';
  if (minutes < 60) return 'Last online ' + ago(minutes, 'minute');
  if (minutes < 60 * 24) return 'Last online ' + ago(Math.round(minutes / 60), 'hour');
  if (minutes < 60 * 24 * 14) return 'Last online ' + ago(Math.round(minutes / 60 / 24), 'day');
  return 'Last online on ' + new Date(time).toLocaleDateString();
}

// Older servers do not say which computers are online. There, sharing something is the only sign of it.
export function presence(device: Device, sources: SharedSource[]) {
  const count = sources.filter(source => source.deviceId === device.id && !source.workspaceId).length;
  const online = device.online ?? (count > 0 ? true : undefined);
  const sharing = count ? `Sharing ${count} thing${count === 1 ? '' : 's'}` : 'Not sharing anything';
  return { online, text: online ? `Online. ${sharing}` : online === false ? device.lastSeen ? lastSeen(device.lastSeen) : 'Has not connected yet' : sharing };
}

export function ComputersPage({ computers, sources, welcome, onConnect }: { computers: Computers; sources: SharedSource[]; welcome: string; onConnect(): void }) {
  const { s } = useTheme();
  const [notice, setNotice] = useState<[string, boolean]>([welcome, false]);
  // Keeps "minutes ago" true while the page stays open.
  const [, tick] = useState(0);
  useEffect(() => { const timer = setInterval(() => tick(value => value + 1), 60_000); return () => clearInterval(timer); }, []);
  const { devices, error } = computers;
  return <ScrollView contentContainerStyle={[s.page, { gap: 18 }]} keyboardShouldPersistTaps="handled">
    <Text style={s.title} accessibilityRole="header">Your computers</Text>
    <Button kind="main" icon="plus" label="Connect a computer" onPress={onConnect} />
    <Feedback text={notice[0] || error} failed={notice[0] ? notice[1] : true} />
    {devices === null && !error && <Text style={s.hint}>Looking for your computers…</Text>}
    {!!devices?.length && <View>{devices.map(device => <Computer key={device.id} device={device} computers={computers} sources={sources} onNotice={(text, failed = false) => setNotice([text, failed])} />)}</View>}
    {!!devices?.length && <Text style={s.hint}>A computer shows as online while it shares something, or while <Text style={s.mono}>remote-code online</Text> runs on it.</Text>}
  </ScrollView>;
}

function Computer({ device, computers, sources, onNotice }: { device: Device; computers: Computers; sources: SharedSource[]; onNotice(text: string, failed?: boolean): void }) {
  const { c, s } = useTheme();
  const [mode, setMode] = useState<'' | 'rename' | 'disconnect'>('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const state = presence(device, sources);
  async function run(action: () => Promise<void>, done: string) {
    setBusy(true); onNotice('');
    try { await action(); setMode(''); onNotice(done); } catch (error) { onNotice((error as Error).message, true); }
    finally { setBusy(false); }
  }
  function rename() {
    const next = name.trim();
    if (!next || next === device.name) setMode(''); else void run(() => computers.rename(device.id, next), `Renamed to ${next}.`);
  }
  return <View style={s.device}>
    <View style={[s.split, { justifyContent: 'flex-start', gap: 16 }]}>
      <View><Icon name="computer" size={28} color={state.online ? c.ink : c.mute} />{state.online && <View style={s.deviceDot} />}</View>
      {mode === 'rename' ? <Field style={s.grow} accessibilityLabel="Computer name" value={name} onChangeText={setName} maxLength={80} autoFocus selectTextOnFocus returnKeyType="done" onSubmitEditing={rename} />
        : <View style={s.grow}><Text style={s.name}>{device.name}</Text><Text style={s.hint}>{state.text}</Text></View>}</View>
    {mode === 'rename' ? <View style={s.row}><Button grow label="Cancel" onPress={() => setMode('')} /><Button grow kind="main" label="Save" disabled={busy} onPress={rename} /></View>
      : mode === 'disconnect' ? <><Text style={s.hint}>It needs a new code to come back.</Text>
        <View style={s.row}><Button grow label="Keep it" onPress={() => setMode('')} />
          <Button grow kind="danger" label="Disconnect" disabled={busy} onPress={() => void run(() => computers.remove(device.id), `Disconnected ${device.name}.`)} /></View></>
      : <View style={s.row}>{device.online !== undefined && <Button grow icon="edit" label="Rename" name={`Rename ${device.name}`} onPress={() => { setName(device.name); setMode('rename'); }} />}
        <Button grow label="Disconnect" name={`Disconnect ${device.name}`} onPress={() => setMode('disconnect')} /></View>}
  </View>;
}

const install = 'git clone https://github.com/Leanstix/remote-code-agent.git\ncd remote-code-agent\nnpm ci && npm run build && npm link';
export function Connect({ server, computers, first, onDone }: { server: string; computers: Computers; first: boolean; onDone(name: string): void }) {
  const { s } = useTheme();
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const pair = `remote-code pair --server ${server}`;
  async function approve() {
    if (busy) return;
    setError('');
    if (code.length < 8) { setError('That code is too short. Check the one your computer shows.'); return; }
    setBusy(true);
    try { onDone((await computers.approve(code, name.trim())).name); } catch (error) { setError((error as Error).message); }
    finally { setBusy(false); }
  }
  const step = (number: number, title: string, children: React.ReactNode) => <View style={s.step}><Text style={s.stepNumber}>{number}</Text>
    <View style={[s.grow, { gap: 12 }]}><Text style={s.heading} accessibilityRole="header">{title}</Text>{children}</View></View>;
  return <ScrollView contentContainerStyle={[s.page, { gap: 30 }]} keyboardShouldPersistTaps="handled">
    <View style={{ gap: 8 }}><Text style={s.title} accessibilityRole="header">{first ? 'Connect your computer' : 'Connect a computer'}</Text><Text style={s.hint}>You do this once for each computer.</Text></View>
    {step(1, 'Install the agent on that computer', <><Text style={s.hint}>It needs Git and Node.js 24 or newer. You do not need tmux, except to share terminals that are already open.</Text>
      <Command>{install}</Command></>)}
    {step(2, 'Ask it for a code', <><Command>{pair}</Command>
      <Button icon="send" label="Send these commands to yourself" onPress={() => void Share.share({ message: `${install}\n${pair}` })} /></>)}
    {step(3, 'Enter the code it shows', <>
      <View><Text style={s.label}>Code from your computer</Text><Field style={{ fontSize: 20, letterSpacing: 3 }} accessibilityLabel="Code from your computer" value={code} maxLength={10} autoCapitalize="characters" autoCorrect={false}
        autoComplete="off" placeholder="7F3A9C04E2" onChangeText={value => { setCode(value.toUpperCase().replace(/[^0-9A-Z]/g, '')); setError(''); }} /></View>
      <View><Text style={s.label}>Name this computer</Text><Field accessibilityLabel="Name this computer" value={name} maxLength={80} placeholder="Office desk" onChangeText={setName} onSubmitEditing={() => void approve()} />
        <Text style={[s.hint, { marginTop: 6 }]}>Optional. You can change it later.</Text></View>
      {error ? <Text accessibilityRole="alert" style={s.error}>{error}</Text> : null}
      <Button kind="main" label={busy ? 'Connecting…' : 'Connect computer'} disabled={busy} onPress={() => void approve()} />
      <Text style={s.hint}>Codes work for ten minutes.</Text></>)}
  </ScrollView>;
}
