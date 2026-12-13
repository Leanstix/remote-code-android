import { StatusBar } from 'expo-status-bar';
import { Alert, KeyboardAvoidingView, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { useEffect, useState } from 'react';
import * as SecureStore from 'expo-secure-store';
import { useFonts } from 'expo-font';
import { Geist_400Regular } from '@expo-google-fonts/geist/400Regular';
import { Geist_500Medium } from '@expo-google-fonts/geist/500Medium';
import { Geist_600SemiBold } from '@expo-google-fonts/geist/600SemiBold';
import { GeistMono_400Regular } from '@expo-google-fonts/geist-mono/400Regular';
import { SignIn } from './src/SignIn';
import type { Session } from './src/api';
import { endSession, restoreSession, sessionKey } from './src/session';
import { ThemeProvider, useDeviceTheme } from './src/theme';
import { Workspace } from './src/Workspace';

export default function App() {
  const theme = useDeviceTheme(), { c, s } = theme;
  const [loaded, broken] = useFonts({ Geist_400Regular, Geist_500Medium, Geist_600SemiBold, GeistMono_400Regular });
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
  // The bar at the top is brand blue everywhere except inside a session, so its area is too.
  return <ThemeProvider value={theme}><SafeAreaProvider><StatusBar style="light" />
    {loading || !(loaded || broken) ? <View style={[s.screen, { backgroundColor: '#2B3FE0' }]} /> : session ? <View style={{ flex: 1, backgroundColor: c.head }}>
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'left', 'right']}><KeyboardAvoidingView style={{ flex: 1 }} behavior="height"><SafeAreaView style={s.screen} edges={['bottom']}>
        <Workspace session={session} onLogout={() => void logout()} /></SafeAreaView></KeyboardAvoidingView></SafeAreaView></View>
      : <KeyboardAvoidingView style={{ flex: 1 }} behavior="height"><SignIn onSession={onSession} /></KeyboardAvoidingView>}
  </SafeAreaProvider></ThemeProvider>;
}
