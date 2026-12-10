import { useState } from 'react';
import { Image, Pressable, ScrollView, Text, View } from 'react-native';
import type { WindowFrame } from './useRelay';
import { styles as s } from './theme';

type Props = {
  frame: WindowFrame | null;
  interactive: boolean;
  onPointer(x: number, y: number, button: 'left' | 'right'): void;
};

export function WindowView({ frame, interactive, onPointer }: Props) {
  const [width, setWidth] = useState(0);
  const [zoom, setZoom] = useState(1);
  if (!frame) return <Text style={s.subtitle}>Waiting for the selected application window…</Text>;
  const imageWidth = width * zoom;
  const height = imageWidth * frame.height / frame.width;
  return <View style={{ flex: 1 }} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
    <View style={[s.row, { marginBottom: 12 }]}>
      <Pressable disabled={zoom <= 1} onPress={() => setZoom(value => Math.max(1, value - 0.5))} accessibilityRole="button">
        <Text style={s.small}>Zoom out</Text></Pressable>
      <Text style={s.small}>{zoom * 100}%</Text>
      <Pressable disabled={zoom >= 4} onPress={() => setZoom(value => Math.min(4, value + 0.5))} accessibilityRole="button">
        <Text style={s.small}>Zoom in</Text></Pressable>
    </View><ScrollView nestedScrollEnabled style={{ flex: 1 }}>
    <ScrollView horizontal nestedScrollEnabled><Pressable disabled={!interactive}
      accessibilityRole={interactive ? 'button' : 'image'} accessibilityLabel="Shared application window"
      onPress={event => { if (imageWidth && height) onPointer(event.nativeEvent.locationX / imageWidth, event.nativeEvent.locationY / height, 'left'); }}
      onLongPress={event => { if (imageWidth && height) onPointer(event.nativeEvent.locationX / imageWidth, event.nativeEvent.locationY / height, 'right'); }}>
      <Image source={{ uri: `data:image/jpeg;base64,${frame.jpeg}` }} resizeMode="contain"
        style={{ width: imageWidth, height }} />
    </Pressable></ScrollView>
    </ScrollView></View>;
}
