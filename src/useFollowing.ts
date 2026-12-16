import { useRef } from 'react';

// The newest is at the end, and the view stays there until the reader moves up. When more appears the end moves away
// by itself, which says nothing about the reader: only a move up in a text as high as before is theirs.
export function useFollowing(margin: number) {
  const { current: at } = useRef({ end: true, top: 0, height: 0,
    start() { at.end = true; },
    moved(top: number, height: number, room: number) {
      at.end = height - top - room < margin || (at.end && (top >= at.top || height !== at.height));
      at.top = top; at.height = height;
    } });
  return at;
}
