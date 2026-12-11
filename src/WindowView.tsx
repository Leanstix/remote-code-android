import { useEffect, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, Text, View, type GestureResponderEvent } from 'react-native';
import type { WindowFrame } from './useRelay';
import { styles as s } from './theme';

type Point = { x: number; y: number };
type Props = {
  frame: WindowFrame | null;
  interactive: boolean;
  busy: boolean;
  onPointer(x: number, y: number, button: 'left' | 'right'): void;
  onScroll(x: number, y: number, deltaX: number, deltaY: number): void;
  onDrag(points: Point[], durationMs: number, frameId: number): void;
};

export function WindowView({ frame, interactive, busy, onPointer, onScroll, onDrag }: Props) {
  const [width, setWidth] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [dragMode, setDragMode] = useState(false);
  const [notice, setNotice] = useState('');
  const position = useRef<Point>({ x: 0.5, y: 0.5 });
  const gesture = useRef<{ points: Point[]; frameId: number; started: number; outside: boolean } | null>(null);
  useEffect(() => { gesture.current = null; }, [frame?.sourceId, dragMode, interactive]);
  if (!frame) return <Text style={s.subtitle}>Waiting for the selected application window…</Text>;
  const imageWidth = width * zoom;
  const height = imageWidth * frame.height / frame.width;
  function point(event: GestureResponderEvent) {
    return { x: event.nativeEvent.locationX / imageWidth, y: event.nativeEvent.locationY / height };
  }
  function move(event: GestureResponderEvent) {
    const current = gesture.current;
    if (!current) return;
    const value = point(event);
    if (value.x < 0 || value.x > 1 || value.y < 0 || value.y > 1) { current.outside = true; return; }
    if (current.points.length >= 64) current.points = current.points.filter((_value, index) => index % 2 === 0);
    current.points.push(value);
  }
  function release(event: GestureResponderEvent) {
    const current = gesture.current;
    if (!current) return;
    move(event); gesture.current = null;
    if (current.outside) { setNotice('Drag cancelled outside the shared window.'); return; }
    onDrag(current.points, Math.max(100, Math.min(3000, Date.now() - current.started)), current.frameId);
  }
  const picture = <Image source={{ uri: `data:image/jpeg;base64,${frame.jpeg}` }} resizeMode="contain" style={{ width: imageWidth, height }} />;
  return <View style={{ flex: 1 }} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
    <View style={[s.row, { marginBottom: 12, flexWrap: 'wrap' }]}>
      <Pressable disabled={zoom <= 1} onPress={() => setZoom(value => Math.max(1, value - 0.5))} accessibilityRole="button"><Text style={s.small}>Zoom out</Text></Pressable>
      <Text style={s.small}>{zoom * 100}%</Text>
      <Pressable disabled={zoom >= 4} onPress={() => setZoom(value => Math.min(4, value + 0.5))} accessibilityRole="button"><Text style={s.small}>Zoom in</Text></Pressable>
      {interactive && <Pressable onPress={() => setDragMode(value => !value)} accessibilityRole="button" accessibilityState={{ selected: dragMode }}>
        <Text style={s.small}>{dragMode ? 'Pan / tap mode' : 'Drag in app'}</Text></Pressable>}
    </View>
    <ScrollView nestedScrollEnabled scrollEnabled={!dragMode} style={{ flex: 1 }}>
      <ScrollView horizontal nestedScrollEnabled scrollEnabled={!dragMode}>
        {dragMode ? <View style={{ width: imageWidth, height }}
          onStartShouldSetResponder={() => interactive && !busy}
          onResponderGrant={event => { setNotice(''); gesture.current = { points: [point(event)], frameId: frame.frameId, started: Date.now(), outside: false }; }}
          onResponderMove={move} onResponderRelease={release} onResponderTerminate={() => { gesture.current = null; }}>
          {picture}
        </View> : <Pressable disabled={!interactive || busy}
          accessibilityRole={interactive ? 'button' : 'image'} accessibilityLabel="Shared application window"
          onPress={event => { const value = point(event); position.current = value; onPointer(value.x, value.y, 'left'); }}
          onLongPress={event => { const value = point(event); position.current = value; onPointer(value.x, value.y, 'right'); }}>
          {picture}
        </Pressable>}
      </ScrollView>
    </ScrollView>
    {interactive && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 12 }}>
      {[['Scroll up', 0, -3], ['Scroll down', 0, 3], ['Scroll left', -3, 0], ['Scroll right', 3, 0]].map(([label, x, y]) =>
        <Pressable key={label} disabled={busy} accessibilityRole="button" onPress={() => onScroll(position.current.x, position.current.y, Number(x), Number(y))}>
          <Text style={s.small}>{label}</Text></Pressable>)}
    </View>}
    {notice ? <Text style={s.error}>{notice}</Text> : null}
  </View>;
}
