import { StatusBar } from 'expo-status-bar';
import { SafeAreaView, Text, StyleSheet } from 'react-native';
export default function App() {
  return <SafeAreaView style={styles.container}><StatusBar style="light" />
    <Text style={styles.brand}>Remote Code ↗</Text><Text style={styles.title}>Your workstation.
Within reach.</Text>
  </SafeAreaView>;
}
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#101919', padding: 28, justifyContent: 'center' },
  brand: { color: '#c3e8a7', fontSize: 22, marginBottom: 48 },
  title: { color: '#e4ebe6', fontSize: 44, fontWeight: '500' },
});
