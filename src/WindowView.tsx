import { useState } from 'react';
import { Image, Pressable, ScrollView, Text } from 'react-native';
import type { WindowFrame } from './useRelay';
import { styles as s } from './theme';

type Props = {
  frame: WindowFrame | null;
  interactive: boolean;
  onPointer(x: number, y: number, button: 'left' | 'right'): void;
};

export function WindowView({ frame, interactive, onPointer }: Props) {
  const [width, setWidth] = useState(0);
  if (!frame) return <Text style={s.subtitle}>Waiting for the selected application window…</Text>;
  const height = width * frame.height / frame.width;
  return <ScrollView style={{ flex: 1 }}>
    <Pressable onLayout={event => setWidth(event.nativeEvent.layout.width)} disabled={!interactive}
      accessibilityRole={interactive ? 'button' : 'image'} accessibilityLabel="Shared application window"
      onPress={event => { if (width && height) onPointer(event.nativeEvent.locationX / width, event.nativeEvent.locationY / height, 'left'); }}
      onLongPress={event => { if (width && height) onPointer(event.nativeEvent.locationX / width, event.nativeEvent.locationY / height, 'right'); }}>
      <Image source={{ uri: `data:image/jpeg;base64,${frame.jpeg}` }} resizeMode="contain"
        style={{ width: '100%', aspectRatio: frame.width / frame.height }} />
    </Pressable>
  </ScrollView>;
}
