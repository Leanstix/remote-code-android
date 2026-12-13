import { useEffect, useRef, useState } from 'react';
import { Image, Pressable, Text, View, type GestureResponderEvent } from 'react-native';
import type { WindowFrame } from './useRelay';
import { styles as s } from './theme';
import { FIT, MAX_SCALE, inside, pictureSize, settle, toPicture, zoomAt, type Point, type Size, type View as Position } from './viewport';

type Props = {
  frame: WindowFrame | null;
  interactive: boolean;
  target: Point | null;
  sideways: boolean;
  onPointer(x: number, y: number, button: 'left' | 'right'): void;
  onScroll(x: number, y: number, deltaX: number, deltaY: number): void;
  onDrag(points: Point[], durationMs: number, frameId: number): void;
};
type Gesture = { kind: 'press' | 'drag' | 'pan' | 'scroll' | 'pinch' | 'done'; corner: Point; start: Point; last: Point; started: number;
  frameId: number; points: Point[]; outside: boolean; rest: Point; pinch?: { view: Position; middle: Point; spread: number }; hold?: ReturnType<typeof setTimeout> };
// Room under a zoomed picture, so the view buttons never hide its last rows.
const STEP = 1.5, SCROLL = 24, BELOW = 64;

export function WindowView({ frame, interactive, target, sideways, onPointer, onScroll, onDrag }: Props) {
  const [room, setRoom] = useState<Size>({ width: 0, height: 0 });
  const [view, setView] = useState<Position>(FIT);
  const [selecting, setSelecting] = useState(false);
  const [notice, setNotice] = useState('');
  const gesture = useRef<Gesture | null>(null);
  const picture = { width: frame?.width ?? 1, height: frame?.height ?? 1 };
  const measured = room.width > 0 && room.height > 0;
  const shown = measured ? settle(view, room, picture, BELOW) : FIT;
  const size = measured ? pictureSize(shown.scale, room, picture) : { width: 0, height: 0 };
  const zoomed = shown.scale > 1;
  useEffect(() => cancel, [frame?.sourceId, frame?.width, frame?.height, interactive]);

  function cancel() { clearTimeout(gesture.current?.hold); gesture.current = null; }
  const locate = (position: Point) => toPicture(position, view, room, picture, BELOW);
  const zoom = (factor: number) => setView(zoomAt(view, shown.scale * factor, { x: room.width / 2, y: room.height / 2 }, room, picture, BELOW));
  function fingers(event: GestureResponderEvent, corner: Point) {
    return event.nativeEvent.touches.map(touch => ({ x: touch.pageX - corner.x, y: touch.pageY - corner.y }));
  }
  function grip([a, b]: Point[]) {
    return { middle: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, spread: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) };
  }
  function start(event: GestureResponderEvent) {
    const { pageX, pageY, locationX, locationY, touches } = event.nativeEvent;
    const current = gesture.current;
    if (current && touches.length > 1) {
      clearTimeout(current.hold);
      current.kind = 'pinch'; current.pinch = { view: shown, ...grip(fingers(event, current.corner)) };
      return;
    }
    cancel(); setNotice('');
    const position = { x: locationX, y: locationY }, spot = locate(position);
    const next: Gesture = { kind: 'press', corner: { x: pageX - locationX, y: pageY - locationY }, start: position, last: position, started: Date.now(),
      frameId: frame!.frameId, points: [spot], outside: !inside(spot), rest: { x: 0, y: 0 } };
    gesture.current = next;
    if (interactive && !selecting) next.hold = setTimeout(() => {
      if (gesture.current !== next || next.kind !== 'press') return;
      next.kind = 'done';
      if (!next.outside) onPointer(spot.x, spot.y, 'right');
    }, 500);
  }
  function move(event: GestureResponderEvent) {
    const current = gesture.current;
    if (!current) return;
    const touches = fingers(event, current.corner);
    if (current.kind === 'pinch') {
      if (touches.length < 2) return;
      // Measured from where the pinch began, so the picture cannot drift away from the fingers.
      const { view: first, middle, spread } = current.pinch!, now = grip(touches);
      const grown = zoomAt(first, first.scale * now.spread / spread, middle, room, picture, BELOW);
      setView(settle({ ...grown, x: grown.x + now.middle.x - middle.x, y: grown.y + now.middle.y - middle.y }, room, picture, BELOW));
      return;
    }
    const position = touches[0];
    if (!position) return;
    const step = { x: position.x - current.last.x, y: position.y - current.last.y };
    if (current.kind === 'press' && Math.hypot(position.x - current.start.x, position.y - current.start.y) >= 10) {
      clearTimeout(current.hold);
      current.kind = interactive && selecting ? 'drag' : zoomed || !interactive ? 'pan' : 'scroll';
    }
    if (current.kind === 'pan') setView(now => {
      const held = settle(now, room, picture, BELOW);
      return settle({ ...held, x: held.x + step.x, y: held.y + step.y }, room, picture, BELOW);
    });
    if (current.kind === 'scroll') {
      current.rest.x -= step.x; current.rest.y -= step.y;
      const steps = { x: Math.trunc(current.rest.x / SCROLL), y: Math.trunc(current.rest.y / SCROLL) };
      if ((steps.x || steps.y) && !current.outside) {
        current.rest.x -= steps.x * SCROLL; current.rest.y -= steps.y * SCROLL;
        const bound = (value: number) => Math.max(-20, Math.min(20, value));
        onScroll(current.points[0].x, current.points[0].y, bound(steps.x), bound(steps.y));
      }
    }
    if (current.kind === 'drag') {
      const spot = locate(position);
      if (!inside(spot)) current.outside = true;
      else {
        if (current.points.length >= 64) current.points = current.points.filter((_point, index) => index % 2 === 0);
        current.points.push(spot);
      }
    }
    current.last = position;
  }
  function release() {
    const current = gesture.current;
    cancel();
    if (current?.kind === 'press' && interactive && !current.outside) onPointer(current.points[0].x, current.points[0].y, 'left');
    if (current?.kind !== 'drag') return;
    if (current.outside) { setNotice('Drag cancelled outside the shared window.'); return; }
    if (current.points.length > 1) onDrag(current.points, Math.max(100, Math.min(3000, Date.now() - current.started)), current.frameId);
  }

  return <View style={s.stage}>
    <View style={s.surface} onLayout={event => { const { width, height } = event.nativeEvent.layout; setRoom({ width, height }); }}
      accessible accessibilityLabel="Shared application window" accessibilityHint={interactive ? 'Tap to click. Hold for a right click. Swipe to scroll. Pinch to zoom.' : 'Pinch to zoom.'}
      onStartShouldSetResponder={() => !!frame} onMoveShouldSetResponder={() => !!frame} onResponderTerminationRequest={() => false}
      onResponderStart={start} onResponderMove={move} onResponderRelease={release} onResponderTerminate={cancel}>
      {/* Positions are measured on the surface, so the picture itself must not receive touches. */}
      {frame ? <View pointerEvents="none" style={{ position: 'absolute', left: shown.x, top: shown.y, ...size }}>
        <Image source={{ uri: `data:image/jpeg;base64,${frame.jpeg}` }} fadeDuration={0} style={size} /></View>
        : <Text style={s.waiting}>Waiting for the picture from your computer…</Text>}
      {frame && interactive && target && <View pointerEvents="none" accessible accessibilityRole="image" accessibilityLabel="Selected typing spot"
        style={[s.windowTarget, { left: shown.x + target.x * size.width - 9, top: shown.y + target.y * size.height - 9 }]} />}
    </View>
    <View style={[s.tools, sideways && s.toolsSideways]}>
      {interactive && <Pressable style={[s.tool, selecting && s.active]} accessibilityRole="button" accessibilityState={{ selected: selecting }}
        accessibilityHint="Drag to select or move things in the app" onPress={() => setSelecting(value => !value)}><Text style={s.toolText}>Drag</Text></Pressable>}
      <Pressable style={[s.tool, !zoomed && s.disabled]} disabled={!zoomed} accessibilityRole="button" accessibilityLabel="Zoom out" onPress={() => zoom(1 / STEP)}><Text style={s.toolText}>−</Text></Pressable>
      <Pressable style={[s.tool, !zoomed && s.disabled]} disabled={!zoomed} accessibilityRole="button" accessibilityLabel="Fit window to screen" onPress={() => setView(FIT)}><Text style={s.toolText}>{zoomed ? `${Math.round(shown.scale * 100)}%` : 'Fit'}</Text></Pressable>
      <Pressable style={[s.tool, shown.scale >= MAX_SCALE && s.disabled]} disabled={shown.scale >= MAX_SCALE} accessibilityRole="button" accessibilityLabel="Zoom in" onPress={() => zoom(STEP)}><Text style={s.toolText}>+</Text></Pressable>
    </View>
    {notice ? <Text style={s.failure}>{notice}</Text> : null}
  </View>;
}
