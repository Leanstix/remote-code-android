import { StatusBar } from 'expo-status-bar';
import { Alert, KeyboardAvoidingView, Text } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { useEffect, useState } from 'react';
import * as SecureStore from 'expo-secure-store';
import { SignIn } from './src/SignIn';
import type { Session } from './src/api';
import { endSession, restoreSession, sessionKey } from './src/session';
import { styles as s } from './src/theme';
import { Workspace } from './src/Workspace';

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    void restoreSession(SecureStore).then(setSession).finally(() => setLoading(false));
  }, []);
  async function onSession(value: Session) {
    await SecureStore.setItemAsync(sessionKey, JSON.stringify(value));
    setSession(value);
  }
  async function logout() {
    if (!session) return;
    try { await endSession(SecureStore, session); setSession(null); }
    catch (error) { Alert.alert('Still signed in', (error as Error).message); }
  }
  return <SafeAreaProvider><SafeAreaView style={s.screen}><StatusBar style="light" />
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="height">
      {loading ? <Text style={s.subtitle}>Connecting…</Text> : session
        ? <Workspace session={session} onLogout={() => void logout()} /> : <SignIn onSession={onSession} />}
    </KeyboardAvoidingView>
  </SafeAreaView></SafeAreaProvider>;
}
