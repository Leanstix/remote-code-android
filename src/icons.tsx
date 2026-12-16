import Svg, { Path, Rect } from 'react-native-svg';
import { useTheme } from './theme';

const paths = {
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', plus: 'M12 5v14M5 12h14', computer: 'M3 5h18v11H3zM8 20h8M12 16v4', back: 'M15 5l-7 7 7 7',
  down: 'M6 9l6 6 6-6', close: 'M6 6l12 12M18 6L6 18', send: 'M5 12h14M13 6l6 6-6 6', check: 'M5 12.5l4.5 4.5L19 7.5',
  eye: 'M2 12s4-6.5 10-6.5S22 12 22 12s-4 6.5-10 6.5S2 12 2 12zM12 9.5a2.5 2.5 0 100 5 2.5 2.5 0 000-5z',
  lock: 'M6 11h12v9H6zM9 11V8a3 3 0 016 0v3', unlock: 'M6 11h12v9H6zM9 11V8a3 3 0 015.8-1', full: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  keys: 'M3 7h18v10H3zM7 11h.01M11 11h.01M15 11h.01M8 14h8', stop: 'M7 7h10v10H7z', chat: 'M4 5h16v11H9l-5 4z', minus: 'M5 12h14',
  user: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 20c1-4 4-5.5 8-5.5s7 1.5 8 5.5', terminal: 'M4 6l5 5-5 5M12 17h8', window: 'M3 5h18v14H3zM3 9h18',
  refresh: 'M20 5v5h-5M4 19v-5h5M19 10a7.5 7.5 0 00-13-3M5 14a7.5 7.5 0 0013 3', edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4',
  mic: 'M12 4a3 3 0 00-3 3v5a3 3 0 006 0V7a3 3 0 00-3-3zM6 11.5a6 6 0 0012 0M12 17.5V21',
  menu: 'M4 7h16M4 12h16M4 17h16', out: 'M7 17L17 7M9 7h8v8',
  shield: 'M12 3l7 2.5V11c0 5-3 8-7 10-4-2-7-5-7-10V5.5z', chip: 'M7 7h10v10H7zM10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4', depth: 'M5 19v-4M12 19V10M19 19V5',
};
export type IconName = keyof typeof paths;
export const Icon = ({ name, size = 22, color, turn }: { name: IconName; size?: number; color?: string; turn?: boolean }) => {
  const { c } = useTheme();
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color ?? c.ink} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" style={turn ? { transform: [{ rotate: '180deg' }] } : undefined}><Path d={paths[name]} /></Svg>;
};

// The prompt and the phone. `tone` colours the prompt; the phone is always coral.
export const Logo = ({ size = 24, tone = '#FFFFFF', bar = '#2B3FE0' }: { size?: number; tone?: string; bar?: string }) =>
  <Svg width={size * 80 / 62} height={size} viewBox="0 0 80 62" fill="none">
    <Path d="M7 7 L31 31 L7 55" stroke={tone} strokeWidth={14} strokeLinecap="round" strokeLinejoin="round" />
    <Rect x={46} width={34} height={62} rx={9} fill="#FF7352" /><Rect x={57} y={51} width={12} height={4} rx={2} fill={bar} /></Svg>;
