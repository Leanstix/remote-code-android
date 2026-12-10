import { StyleSheet } from 'react-native';
export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#101919' },
  content: { padding: 24, gap: 16, flexGrow: 1 },
  brand: { color: '#c3e8a7', fontSize: 23, fontWeight: '600' },
  title: { color: '#e4ebe6', fontSize: 36, fontWeight: '500', marginTop: 24 },
  subtitle: { color: '#a7b7ae', fontSize: 15, lineHeight: 23 },
  label: { color: '#c5d2ca', fontSize: 13, marginBottom: 8 },
  field: { backgroundColor: '#192422', color: '#eef5ed', borderColor: '#46544c', borderWidth: 1, borderRadius: 10, padding: 15, fontSize: 16 },
  button: { backgroundColor: '#c3e8a7', borderRadius: 10, padding: 16, alignItems: 'center' },
  buttonText: { color: '#17231a', fontSize: 16, fontWeight: '600' },
  disabled: { opacity: 0.45 },
  error: { color: '#ffb5a5', lineHeight: 22 },
  card: { backgroundColor: '#192422', padding: 18, borderRadius: 12, borderWidth: 1, borderColor: '#34413b', gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16 },
  small: { color: '#95aa9e', fontSize: 12, lineHeight: 18 },
  heading: { color: '#e4ebe6', fontSize: 18, fontWeight: '500' },
  terminal: { color: '#d2dfd3', fontFamily: 'monospace', fontSize: 12, lineHeight: 19, padding: 16 },
});
