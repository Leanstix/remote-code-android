import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, serverOrigin, type Session } from './api';
import { Logo } from './icons';
import { useTheme } from './theme';
import { Button, Field } from './ui';

const given = process.env.EXPO_PUBLIC_API_URL ?? '';
export function SignIn({ onSession }: { onSession: (session: Session) => Promise<void> }) {
  const { s } = useTheme();
  const { top, bottom } = useSafeAreaInsets();
  const [register, setRegister] = useState(false);
  const [server, setServer] = useState(given);
  // A build made for one server does not ask for it.
  const [own, setOwn] = useState(!given);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit() {
    if (busy) return;
    setBusy(true); setError('');
    try {
      if (!server.trim()) throw new Error('Enter the address of your Remote Code server.');
      const origin = serverOrigin(server);
      if (register && password.length < 12) throw new Error('Use at least 12 characters for the password.');
      const result = await api<Omit<Session, 'server'>>(origin, `/auth/${register ? 'register' : 'login'}`, { email: email.trim(), password });
      await onSession({ ...result, server: origin });
      setPassword('');
    } catch (error) { setError((error as Error).message); }
    finally { setBusy(false); }
  }
  return <ScrollView style={{ flex: 1, backgroundColor: '#2B3FE0' }} contentContainerStyle={s.auth} keyboardShouldPersistTaps="handled">
    <View style={[s.authArt, { paddingTop: top + 26 }]}>
      {/* The logo again at poster size, running off the edge. */}
      <View style={{ position: 'absolute', right: -70, bottom: -46 }}><Svg width={300} height={250} viewBox="0 0 620 520"><Path d="M60 60 L250 250 L60 440" fill="none" stroke="#3D4FEA" strokeWidth={96} strokeLinecap="round" strokeLinejoin="round" />
        <Rect x={360} y={10} width={240} height={480} rx={52} fill="#FF7352" /></Svg></View>
      <View style={[s.row, { gap: 12 }]}><Logo size={24} /><Text style={s.topName}>Remote Code</Text></View>
      <Text style={s.authLine}>Your workstation,{'\n'}within reach</Text></View>
    <View style={[s.authForm, { paddingBottom: bottom + 28 }]}><View style={s.narrow}>
      <Text style={s.title} accessibilityRole="header">{register ? 'Create your account' : 'Sign in'}</Text>
      {own && <View><Text style={s.label}>Server address</Text><Field value={server} onChangeText={setServer} autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder="https://your-server.example" accessibilityLabel="Server address" /></View>}
      <View><Text style={s.label}>Email</Text><Field value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" accessibilityLabel="Email" /></View>
      <View><Text style={s.label}>Password</Text><Field value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoComplete={register ? 'new-password' : 'current-password'} accessibilityLabel="Password"
        returnKeyType="go" onSubmitEditing={() => void submit()} />
        {register && <Text style={[s.hint, { marginTop: 6 }]}>Use at least 12 characters. There is no password reset yet, so keep it somewhere safe.</Text>}</View>
      {error ? <Text style={s.error} accessibilityRole="alert">{error}</Text> : null}
      <Button kind="main" label={busy ? 'One moment…' : register ? 'Create account' : 'Sign in'} disabled={busy} onPress={() => void submit()} />
      <Button kind="plain" label={register ? 'I already have an account' : 'Create an account'} onPress={() => { setError(''); setRegister(value => !value); }} />
      {!own && <Button kind="plain" label="Use my own server" onPress={() => { setServer(''); setOwn(true); }} />}
    </View></View>
  </ScrollView>;
}
