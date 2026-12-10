import { StatusBar } from 'expo-status-bar';
import { KeyboardAvoidingView, Text } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { useEffect, useState } from 'react';
import * as SecureStore from 'expo-secure-store';
import { SignIn } from './src/SignIn';
import { api, type Session } from './src/api';
import { styles as s } from './src/theme';

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  useEffect(() => {
    void SecureStore.getItemAsync('remote-code-session').then(async saved => {
      if (!saved) return;
      const value: Session = JSON.parse(saved);
      await api(value.server, '/me', undefined, value.token);
      setSession(value);
    }).catch(() => { void SecureStore.deleteItemAsync('remote-code-session'); });
  }, []);
  async function onSession(value: Session) {
    await SecureStore.setItemAsync('remote-code-session', JSON.stringify(value));
    setSession(value);
  }
  return <SafeAreaProvider><SafeAreaView style={s.screen}><StatusBar style="light" />
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="height">
      {session ? <Text style={s.brand}>Signed in as {session.user.email}</Text> : <SignIn onSession={onSession} />}
    </KeyboardAvoidingView>
  </SafeAreaView></SafeAreaProvider>;
}
