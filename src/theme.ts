import { createContext, useContext } from 'react';
import { StyleSheet, useColorScheme } from 'react-native';

const light = { bg: '#FFFFFF', soft: '#F4F3F7', line: '#DEDDE6', field: '#8E90A6', ink: '#14162B', mute: '#585B73', brand: '#2B3FE0', onBrand: '#FFFFFF', tint: '#E7EAFF',
  call: '#FF7352', onCall: '#2A0D05', callSoft: '#FFE8E0', callText: '#9A2E0E', head: '#2435CC', headMute: '#CDD4FF', stage: '#10122A', output: '#D5D8F0', good: '#14804A', online: '#8FE3C0' };
export type Colors = typeof light;
const dark: Colors = { bg: '#0E1020', soft: '#181B30', line: '#2E3250', field: '#6C7196', ink: '#EEF0FC', mute: '#A6ABC9', brand: '#93A0FF', onBrand: '#0E1020', tint: '#242B58',
  call: '#FF7352', onCall: '#2A0D05', callSoft: '#3A2024', callText: '#FFB49F', head: '#171C4E', headMute: '#B4BBEE', stage: '#070814', output: '#D5D8F0', good: '#7FDBA6', online: '#8FE3C0' };

// Android picks a font file by family name, so each weight is its own family.
export const fonts = { regular: 'Geist_400Regular', medium: 'Geist_500Medium', semibold: 'Geist_600SemiBold', mono: 'GeistMono_400Regular' };

const make = (c: Colors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.bg },
  text: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 24, color: c.ink },
  strong: { fontFamily: fonts.semibold },
  mute: { color: c.mute },
  hint: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, color: c.mute },
  title: { fontFamily: fonts.semibold, fontSize: 30, lineHeight: 34, letterSpacing: -0.8, color: c.ink },
  heading: { fontFamily: fonts.semibold, fontSize: 20, lineHeight: 26, letterSpacing: -0.2, color: c.ink },
  name: { fontFamily: fonts.semibold, fontSize: 17, lineHeight: 23, color: c.ink },
  mono: { fontFamily: fonts.mono, fontSize: 13.5, lineHeight: 21, color: c.ink },
  error: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 22, color: c.callText },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  split: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  grow: { flex: 1, minWidth: 0 },

  button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 46, paddingHorizontal: 16, borderRadius: 11, borderWidth: 1, borderColor: c.line, backgroundColor: c.bg },
  buttonMain: { backgroundColor: c.brand, borderColor: c.brand },
  buttonPlain: { backgroundColor: 'transparent', borderColor: 'transparent' },
  buttonOn: { backgroundColor: c.tint, borderColor: c.brand },
  buttonDanger: { backgroundColor: c.callSoft, borderColor: c.callSoft },
  buttonTwo: { flex: 1, gap: 2, paddingVertical: 10 },
  buttonDetail: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 21, color: c.mute },
  buttonText: { flexShrink: 1, fontFamily: fonts.medium, fontSize: 16, lineHeight: 22, color: c.ink },
  square: { width: 46, paddingHorizontal: 0 },
  off: { opacity: 0.45 },
  pressed: { opacity: 0.7 },

  label: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 21, marginBottom: 7, color: c.ink },
  input: { minHeight: 50, paddingHorizontal: 14, paddingVertical: 11, borderRadius: 11, borderWidth: 1, borderColor: c.field, backgroundColor: c.bg, fontFamily: fonts.regular, fontSize: 16, color: c.ink },
  inputFocus: { borderColor: c.call, borderWidth: 2, paddingHorizontal: 13, paddingVertical: 10 },

  top: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 58, paddingLeft: 18, paddingRight: 8, backgroundColor: c.head },
  topName: { fontFamily: fonts.semibold, fontSize: 18, color: '#FFFFFF' },
  topLink: { fontFamily: fonts.regular, fontSize: 14, color: c.headMute },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: c.headMute },
  nav: { flexDirection: 'row', gap: 6, padding: 6, borderTopWidth: 1, borderColor: c.line, backgroundColor: c.bg },
  navItem: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3, minHeight: 54, borderRadius: 11 },
  navText: { fontFamily: fonts.medium, fontSize: 13, color: c.mute },
  badge: { position: 'absolute', left: 15, top: -6, minWidth: 19, height: 19, paddingHorizontal: 5, borderRadius: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: c.call },
  badgeText: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 16, color: c.onCall },
  banner: { paddingHorizontal: 18, paddingVertical: 12, gap: 10, backgroundColor: c.callSoft },
  bannerText: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 21, color: c.callText },

  page: { flexGrow: 1, width: '100%', maxWidth: 720, alignSelf: 'center', gap: 26, paddingHorizontal: 18, paddingTop: 26, paddingBottom: 40 },
  waiting: { gap: 12, padding: 18, borderRadius: 16, backgroundColor: c.callSoft },
  waitingWho: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 21, color: c.callText },
  waitingDetail: { padding: 13, borderRadius: 9, backgroundColor: c.bg },
  empty: { gap: 6, padding: 20, borderRadius: 16, backgroundColor: c.soft },
  card: { overflow: 'hidden', borderRadius: 16, borderWidth: 1, borderColor: c.line, backgroundColor: c.bg },
  cardText: { gap: 2, padding: 16 },
  thumb: { height: 150, overflow: 'hidden', backgroundColor: c.stage },
  thumbMiddle: { alignItems: 'center', justifyContent: 'center' },
  thumbChat: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 14, backgroundColor: c.tint },
  thumbText: { padding: 14, fontFamily: fonts.mono, fontSize: 11.5, lineHeight: 17.5, color: c.output },

  device: { gap: 14, paddingVertical: 20, borderTopWidth: 1, borderColor: c.line },
  deviceDot: { position: 'absolute', right: -4, top: -3, width: 13, height: 13, borderRadius: 7, borderWidth: 2, borderColor: c.bg, backgroundColor: c.good },
  step: { flexDirection: 'row', gap: 14 },
  stepNumber: { width: 22, fontFamily: fonts.semibold, fontSize: 20, lineHeight: 26, color: c.brand },
  command: { padding: 14, borderRadius: 11, backgroundColor: c.stage },
  commandText: { fontFamily: fonts.mono, fontSize: 13.5, lineHeight: 21, color: c.output },

  bar: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 60, paddingRight: 10, paddingLeft: 4, borderBottomWidth: 1, borderColor: c.line, backgroundColor: c.bg },
  state: { flexDirection: 'row', alignItems: 'center', gap: 7, marginHorizontal: 4 },
  stateText: { fontFamily: fonts.regular, fontSize: 14, color: c.mute },
  cursor: { width: 8, height: 16, borderRadius: 2, backgroundColor: c.call },
  stage: { flex: 1, backgroundColor: c.stage },
  surface: { flex: 1, overflow: 'hidden' },
  stageText: { padding: 32, textAlign: 'center', fontFamily: fonts.regular, fontSize: 16, lineHeight: 24, color: c.output },
  stageNotice: { position: 'absolute', left: 10, right: 10, bottom: 10, padding: 12, borderRadius: 11, overflow: 'hidden', backgroundColor: c.callSoft, color: c.callText, fontFamily: fonts.medium, fontSize: 15, lineHeight: 21 },
  terminal: { padding: 14, fontFamily: fonts.mono, fontSize: 12.5, lineHeight: 19, color: c.output },
  controls: { gap: 8, paddingHorizontal: 10, paddingVertical: 10, borderTopWidth: 1, borderColor: c.line, backgroundColor: c.bg },
  aside: { width: 244, flexGrow: 0, borderLeftWidth: 1, borderColor: c.line, backgroundColor: c.bg },
  seg: { flexDirection: 'row', gap: 3, padding: 4, borderRadius: 12, backgroundColor: c.soft, alignSelf: 'flex-start', maxWidth: '100%' },
  segItem: { flexShrink: 1, minHeight: 40, justifyContent: 'center', paddingHorizontal: 13, borderRadius: 9 },
  segOn: { backgroundColor: c.bg, elevation: 1 },
  segText: { fontFamily: fonts.medium, fontSize: 15, color: c.mute, textAlign: 'center' },
  keyRow: { gap: 7, paddingRight: 10 },
  settings: { flexDirection: 'row', marginTop: -6, marginBottom: -6 },
  setting: { flexDirection: 'row', alignItems: 'center', flexShrink: 1, gap: 6, minHeight: 46, paddingHorizontal: 8, borderRadius: 11 },
  settingText: { flexShrink: 1, fontFamily: fonts.medium, fontSize: 15, lineHeight: 21, color: c.mute },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  message: { flex: 1, maxHeight: 130, textAlignVertical: 'center' },
  feedback: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 21, color: c.mute },

  log: { flexGrow: 1, width: '100%', maxWidth: 760, alignSelf: 'center', gap: 18, padding: 18 },
  you: { alignSelf: 'flex-end', maxWidth: '86%', paddingHorizontal: 16, paddingVertical: 12, borderRadius: 16, borderBottomRightRadius: 5, backgroundColor: c.tint },
  code: { padding: 14, borderRadius: 11, backgroundColor: c.stage },
  inlineCode: { fontFamily: fonts.mono, fontSize: 14, backgroundColor: c.soft },
  table: { flexGrow: 0, overflow: 'hidden', borderWidth: 1, borderColor: c.line, borderRadius: 10 },
  tableRow: { flexDirection: 'row' }, tableHead: { backgroundColor: c.soft }, tableLine: { borderTopWidth: 1, borderColor: c.line },
  cell: { flexShrink: 0, paddingHorizontal: 13, paddingVertical: 9 },
  cellText: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, color: c.ink },
  entryStep: { flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 32 },
  added: { color: '#8FE3C0' }, removed: { color: '#FFB49F' },
  dock: { gap: 10, width: '100%', maxWidth: 760, alignSelf: 'center', paddingHorizontal: 12, paddingTop: 8, paddingBottom: 10 },
  pick: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 12 },
  pickOn: { backgroundColor: c.tint },
  tag: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 7, overflow: 'hidden', fontFamily: fonts.medium, fontSize: 14, backgroundColor: c.call, color: c.onCall },

  shade: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(7, 8, 20, .55)' },
  sheet: { width: '100%', maxWidth: 640, maxHeight: '92%', alignSelf: 'center', borderTopLeftRadius: 22, borderTopRightRadius: 22, backgroundColor: c.bg },
  sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingLeft: 20, paddingRight: 10, paddingTop: 12 },
  sheetBody: { gap: 16, paddingHorizontal: 20, paddingTop: 8 },

  auth: { flexGrow: 1, backgroundColor: '#2B3FE0' },
  authArt: { flexGrow: 1, minHeight: 190, justifyContent: 'space-between', gap: 22, paddingHorizontal: 24, paddingTop: 26, paddingBottom: 30, overflow: 'hidden' },
  authLine: { fontFamily: fonts.semibold, fontSize: 38, lineHeight: 41, letterSpacing: -1.2, color: '#FFFFFF' },
  authForm: { gap: 16, paddingHorizontal: 24, paddingTop: 28, paddingBottom: 28, borderTopLeftRadius: 26, borderTopRightRadius: 26, backgroundColor: c.bg },
  narrow: { width: '100%', maxWidth: 440, alignSelf: 'center', gap: 16 },
});
export type Styles = ReturnType<typeof make>;
const themes = { light: { c: light, s: make(light), dark: false }, dark: { c: dark, s: make(dark), dark: true } };
const Theme = createContext(themes.light);
export const ThemeProvider = Theme.Provider;
// The app looks the way the phone is set and changes with it. Nothing is stored and there is no switch.
export const useDeviceTheme = () => themes[useColorScheme() === 'dark' ? 'dark' : 'light'];
export const useTheme = () => useContext(Theme);
