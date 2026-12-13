import { useState } from 'react';
import { Text, TextInput, View, Pressable, ScrollView } from 'react-native';
import { api, serverOrigin, type Session } from './api';
import { styles as s } from './theme';

export function SignIn({ onSession }: { onSession: (session: Session) => Promise<void> }) {
  const [server, setServer] = useState(process.env.EXPO_PUBLIC_API_URL ?? '');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function login() {
    setBusy(true); setError('');
    try {
      const origin = serverOrigin(server);
      const result = await api<Omit<Session, 'server'>>(origin, '/auth/login', { email, password });
      await onSession({ ...result, server: origin });
      setPassword('');
    } catch (error) { setError((error as Error).message); }
    finally { setBusy(false); }
  }
  return <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
    <Text style={s.brand}>Remote Code</Text><Text style={[s.title, { fontSize: 34 }]}>Your workstation.{ '\n' }Within reach.</Text>
    <Text style={s.subtitle}>Sign in with the account you created on the website.</Text>
    <View><Text style={s.label}>Server URL</Text><TextInput style={s.field} value={server} onChangeText={setServer}
      autoCapitalize="none" keyboardType="url" placeholder="https://your-server.example" placeholderTextColor="#789080" accessibilityLabel="Server URL" /></View>
    <View><Text style={s.label}>Email</Text><TextInput style={s.field} value={email} onChangeText={setEmail}
      autoCapitalize="none" keyboardType="email-address" autoComplete="email" accessibilityLabel="Email" /></View>
    <View><Text style={s.label}>Password</Text><TextInput style={s.field} value={password} onChangeText={setPassword}
      secureTextEntry autoComplete="current-password" accessibilityLabel="Password" /></View>
    {error ? <Text style={s.error} accessibilityRole="alert">{error}</Text> : null}
    <Pressable style={[s.button, busy && s.disabled]} disabled={busy} onPress={() => void login()} accessibilityRole="button">
      <Text style={s.buttonText}>{busy ? 'Connecting…' : 'Sign in →'}</Text></Pressable>
  </ScrollView>;
}
