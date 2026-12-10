import { StatusBar } from 'expo-status-bar';
import { KeyboardAvoidingView, Text } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { useEffect, useState } from 'react';
import * as SecureStore from 'expo-secure-store';
import { SignIn } from './src/SignIn';
import { api, type Session } from './src/api';
import { styles as s } from './src/theme';
import { Workspace } from './src/Workspace';

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    void SecureStore.getItemAsync('remote-code-session').then(async saved => {
      if (!saved) return;
      const value: Session = JSON.parse(saved);
      await api(value.server, '/me', undefined, value.token);
      setSession(value);
    }).catch(() => { void SecureStore.deleteItemAsync('remote-code-session'); }).finally(() => setLoading(false));
  }, []);
  async function onSession(value: Session) {
    await SecureStore.setItemAsync('remote-code-session', JSON.stringify(value));
    setSession(value);
  }
  async function logout() {
    const value = session;
    await SecureStore.deleteItemAsync('remote-code-session');
    setSession(null);
    if (value) await api(value.server, '/auth/logout', {}, value.token).catch(() => {});
  }
  return <SafeAreaProvider><SafeAreaView style={s.screen}><StatusBar style="light" />
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="height">
      {loading ? <Text style={s.subtitle}>Connecting…</Text> : session
        ? <Workspace session={session} onLogout={() => void logout()} /> : <SignIn onSession={onSession} />}
    </KeyboardAvoidingView>
  </SafeAreaView></SafeAreaProvider>;
}
