import { useEffect, useRef, useState } from 'react';
import { BackHandler, Pressable, Text, View, useWindowDimensions } from 'react-native';
import type { Session as Account } from './api';
import { ComputersPage, Connect, useComputers } from './Computers';
import { Home } from './Home';
import { Icon, Logo, type IconName } from './icons';
import { Session, type Kept } from './Session';
import { ShareSheet, type ShareKind } from './ShareSheet';
import { useTheme } from './theme';
import { Button, Sheet } from './ui';
import { keyOf, useRelay } from './useRelay';
import { waitingIn } from './Waiting';

const status = { connecting: 'Connecting…', connected: 'Connected', reconnecting: 'Reconnecting…', refused: 'Signed out', broken: 'Not connected' };
const trouble = { reconnecting: 'Connection lost, reconnecting. Your computer keeps working, and nothing you type is sent until you’re back.', refused: 'You were signed out. Sign in again to reconnect.',
  broken: 'This app and the server no longer understand each other. Update the app to reconnect.' };

export function Workspace({ session, onLogout }: { session: Account; onLogout: () => void }) {
  const { c, s } = useTheme();
  const relay = useRelay(session.server, session.token);
  const computers = useComputers(session);
  const { selected, link } = relay;
  const sideways = useWindowDimensions().height < 480;
  const [page, setPage] = useState<'home' | 'computers' | 'connect'>('home');
  const [share, setShare] = useState<ShareKind | null>(null);
  const [account, setAccount] = useState(false);
  const [welcome, setWelcome] = useState('');
  const kept = useRef<Kept>({ drafts: {}, keys: {} });
  // The relay reports names and presence as they change; the list itself comes from the account.
  useEffect(() => { if (relay.devices) computers.setDevices(relay.devices); }, [relay.devices]);
  const away = !!selected || page !== 'home';
  useEffect(() => {
    if (!away) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => { if (selected) relay.clear(); else setPage(page === 'connect' ? 'computers' : 'home'); return true; });
    return () => back.remove();
  }, [away, page, !selected]);

  const { devices } = computers;
  const first = devices?.length === 0;
  const waiting = waitingIn(relay.sources).length;
  const item = (name: string, icon: IconName, current: boolean, press: () => void, count = 0) => <Pressable key={name} style={[s.navItem, current && { backgroundColor: c.tint }]} accessibilityRole="tab"
    accessibilityLabel={count ? `${name}, ${count} waiting` : name} accessibilityState={{ selected: current }} onPress={press}>
    <View><Icon name={icon} size={22} color={current ? c.ink : c.mute} />{count > 0 && <View style={s.badge}><Text style={s.badgeText}>{count}</Text></View>}</View>
    <Text style={[s.navText, current && { color: c.ink }]}>{name}</Text></Pressable>;
  const banner = link !== 'connecting' && link !== 'connected' && <View style={s.banner} accessibilityLiveRegion="polite"><Text style={s.bannerText}>{trouble[link]}</Text>
    {link === 'refused' && <Button label="Sign in" onPress={onLogout} />}</View>;

  return <View style={s.screen}>
    {!selected && <View style={[s.top, sideways && { minHeight: 48 }]}><Logo size={22} bar={c.head} /><Text style={[s.topName, s.grow]} numberOfLines={1}>Remote Code</Text>
      <View style={[s.dot, link === 'connected' && { backgroundColor: c.online }]} /><Text style={s.topLink}>{status[link]}</Text>
      <Pressable style={{ width: 46, height: 46, alignItems: 'center', justifyContent: 'center' }} accessibilityRole="button" accessibilityLabel="Account" onPress={() => setAccount(true)}><Icon name="user" color="#FFFFFF" /></Pressable></View>}
    {banner}
    {selected ? <Session key={keyOf(selected)} relay={relay} selected={selected} kept={kept.current} onShare={() => setShare(selected.kind === 'chat' ? 'ai' : selected.kind)} />
      : <><View style={{ flex: 1 }}>
        {page === 'connect' || (first && page === 'home') ? <Connect server={session.server} computers={computers} first={first} onDone={name => { setWelcome(`Connected ${name}.`); setPage('computers'); }} />
          : page === 'computers' ? <ComputersPage computers={computers} sources={relay.sources} welcome={welcome} onConnect={() => { setWelcome(''); setPage('connect'); }} />
          : <Home relay={relay} devices={devices} onShare={() => setShare('ai')} />}</View>
        <View style={s.nav} accessibilityRole="tablist">{item('Home', 'home', page === 'home', () => setPage('home'), waiting)}{item('Computers', 'computer', page !== 'home', () => { setWelcome(''); setPage('computers'); })}
          {item('Share', 'plus', false, () => setShare('ai'))}</View></>}
    {share && <ShareSheet start={share} onClose={() => setShare(null)} />}
    {account && <Sheet title="Your account" onClose={() => setAccount(false)}><View><Text style={s.text}>{session.user.email}</Text><Text style={s.hint}>{session.server.replace(/^https?:\/\//, '')}</Text></View>
      <Text style={s.hint}>Signing out here does not stop anything your computers are doing.</Text>
      <Button icon="out" label="Sign out" onPress={onLogout} /></Sheet>}
  </View>;
}
