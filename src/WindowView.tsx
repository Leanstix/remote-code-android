import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Image, ScrollView, Text, Vibration, View, type GestureResponderEvent } from 'react-native';
import type { WindowFrame } from './useRelay';
import { useTheme } from './theme';
import { Button, Choice } from './ui';
import { FIT, MAX_SCALE, inside, pictureSize, settle, toPicture, zoomAt, type Point, type Size, type View as Position } from './viewport';

type Props = {
  frame: WindowFrame | null;
  interactive: boolean;
  sideways: boolean;
  // What the rest of the session adds: a title before the controls, one thing next to the zoom buttons and the rest after them.
  head?: ReactNode;
  extra?: ReactNode;
  children: ReactNode;
  onPointer(x: number, y: number, button: 'left' | 'right', frameId: number): void;
  onScroll(x: number, y: number, deltaX: number, deltaY: number): void;
  onDrag(points: Point[], durationMs: number, frameId: number): void;
};
type Gesture = { kind: 'press' | 'drag' | 'pan' | 'scroll' | 'pinch' | 'done'; corner: Point; start: Point; last: Point; started: number;
  frameId: number; points: Point[]; outside: boolean; rest: Point; pinch?: { view: Position; middle: Point; spread: number }; hold?: ReturnType<typeof setTimeout> };
type Mode = 'use' | 'drag' | 'look';
const STEP = 1.5, SCROLL = 24;

export function WindowView({ frame, interactive, sideways, onPointer, onScroll, onDrag, head, extra, children }: Props) {
  const { s } = useTheme();
  const [room, setRoom] = useState<Size>({ width: 0, height: 0 });
  const [view, setView] = useState<Position>(FIT);
  const [mode, setMode] = useState<Mode>('use');
  const looking = mode === 'look', selecting = mode === 'drag';
  const [notice, setNotice] = useState('');
  const gesture = useRef<Gesture | null>(null);
  const picture = { width: frame?.width ?? 1, height: frame?.height ?? 1 };
  const measured = room.width > 0 && room.height > 0;
  const shown = measured ? settle(view, room, picture) : FIT;
  const size = measured ? pictureSize(shown.scale, room, picture) : { width: 0, height: 0 };
  const zoomed = shown.scale > 1;
  useEffect(() => cancel, [frame?.sourceId, frame?.width, frame?.height, interactive]);

  function cancel() { clearTimeout(gesture.current?.hold); gesture.current = null; }
  const locate = (position: Point) => toPicture(position, view, room, picture);
  const zoom = (factor: number) => setView(zoomAt(view, shown.scale * factor, { x: room.width / 2, y: room.height / 2 }, room, picture));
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
    if (interactive && mode === 'use') next.hold = setTimeout(() => {
      if (gesture.current !== next || next.kind !== 'press') return;
      next.kind = 'done';
      if (!next.outside) { Vibration.vibrate(15); onPointer(spot.x, spot.y, 'right', next.frameId); }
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
      const grown = zoomAt(first, first.scale * now.spread / spread, middle, room, picture);
      setView(settle({ ...grown, x: grown.x + now.middle.x - middle.x, y: grown.y + now.middle.y - middle.y }, room, picture));
      return;
    }
    const position = touches[0];
    if (!position) return;
    const step = { x: position.x - current.last.x, y: position.y - current.last.y };
    if (current.kind === 'press' && Math.hypot(position.x - current.start.x, position.y - current.start.y) >= 10) {
      clearTimeout(current.hold);
      current.kind = interactive && selecting ? 'drag' : zoomed || looking || !interactive ? 'pan' : 'scroll';
    }
    if (current.kind === 'pan') setView(now => {
      const held = settle(now, room, picture);
      return settle({ ...held, x: held.x + step.x, y: held.y + step.y }, room, picture);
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
    if (current?.kind === 'press' && interactive && !looking && !current.outside) onPointer(current.points[0].x, current.points[0].y, 'left', current.frameId);
    if (current?.kind !== 'drag') return;
    if (current.outside) { setNotice('Drag cancelled outside the shared window.'); return; }
    if (current.points.length > 1) onDrag(current.points, Math.max(100, Math.min(3000, Date.now() - current.started)), current.frameId);
  }

  const help = { use: 'Tap, swipe and hold work on the window.', drag: 'Drag to select text or move things in the window.', look: 'Dragging moves the picture only. Nothing reaches the window.' }[mode];
  return <View style={{ flex: 1, flexDirection: sideways ? 'row' : 'column' }}>
    <View style={s.stage}>
      <View style={s.surface} onLayout={event => { const { width, height } = event.nativeEvent.layout; setRoom({ width, height }); }}
        accessible accessibilityLabel="Shared app window" accessibilityHint={interactive ? `${help} Pinch to zoom.` : 'Pinch to zoom.'}
        onStartShouldSetResponder={() => !!frame} onMoveShouldSetResponder={() => !!frame} onResponderTerminationRequest={() => false}
        onResponderStart={start} onResponderMove={move} onResponderRelease={release} onResponderTerminate={cancel}>
        {/* Positions are measured on the surface, so the picture itself must not receive touches. */}
        {frame ? <View pointerEvents="none" style={{ position: 'absolute', left: shown.x, top: shown.y, ...size }}>
          <Image source={{ uri: `data:image/jpeg;base64,${frame.jpeg}` }} fadeDuration={0} style={size} /></View>
          : <Text style={s.stageText}>Waiting for the picture from your computer…</Text>}
      </View>
      {notice ? <Text accessibilityLiveRegion="polite" style={s.stageNotice}>{notice}</Text> : null}
    </View>
    <Controls sideways={sideways}>{head}
      {interactive && <><Choice label="Mode" value={mode} onChange={setMode} options={[['use', 'Tap'], ['drag', 'Drag'], ['look', sideways ? 'Look' : 'Look around']]} />
        {mode !== 'use' && <Text style={s.hint}>{help}</Text>}</>}
      <View style={s.row}>
        <Button iconOnly icon="minus" label="Zoom out" name="Zoom out" disabled={!zoomed} onPress={() => zoom(1 / STEP)} />
        <Button label={zoomed ? `${Math.round(shown.scale * 100)}%` : 'Fit'} name="Fit window to screen" disabled={!zoomed} onPress={() => setView(FIT)} />
        <Button iconOnly icon="plus" label="Zoom in" name="Zoom in" disabled={shown.scale >= MAX_SCALE} onPress={() => zoom(STEP)} />
        {extra}
      </View>
      {children}
    </Controls>
  </View>;
}

// Below the picture, or beside it on a phone held sideways, so the picture keeps the height.
export function Controls({ sideways, children }: { sideways?: boolean; children: ReactNode }) {
  const { s } = useTheme();
  return sideways ? <ScrollView style={s.aside} contentContainerStyle={{ gap: 10, padding: 10 }} keyboardShouldPersistTaps="handled">{children}</ScrollView> : <View style={s.controls}>{children}</View>;
}
