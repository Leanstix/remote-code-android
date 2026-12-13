// Where the shared picture sits inside its surface. `scale` 1 fits the whole picture;
// `x` and `y` are the offset of its top-left corner in surface pixels.
export type Size = { width: number; height: number };
export type Point = { x: number; y: number };
export type View = { scale: number; x: number; y: number };
export const MAX_SCALE = 8;
export const FIT: View = { scale: 1, x: 0, y: 0 };

export function pictureSize(scale: number, surface: Size, picture: Size): Size {
  const fit = Math.min(surface.width / picture.width, surface.height / picture.height) * scale;
  return { width: picture.width * fit, height: picture.height * fit };
}

// Keeps a small picture centred and never lets a large one be dragged out of sight.
// `below` leaves room under a zoomed picture so on-screen buttons never hide its last rows.
export function settle(view: View, surface: Size, picture: Size, below = 0): View {
  const scale = Math.min(MAX_SCALE, Math.max(1, view.scale));
  const size = pictureSize(scale, surface, picture);
  const axis = (offset: number, room: number, length: number, spare = 0) =>
    length <= room ? (room - length) / 2 : Math.min(0, Math.max(room - length - spare, offset));
  return { scale, x: axis(view.x, surface.width, size.width), y: axis(view.y, surface.height, size.height, scale > 1 ? below : 0) };
}

// Changes the zoom while the spot under `at` stays where it is.
export function zoomAt(view: View, scale: number, at: Point, surface: Size, picture: Size, below = 0): View {
  const current = settle(view, surface, picture, below);
  const next = Math.min(MAX_SCALE, Math.max(1, scale));
  const ratio = next / current.scale;
  return settle({ scale: next, x: at.x - (at.x - current.x) * ratio, y: at.y - (at.y - current.y) * ratio }, surface, picture, below);
}

// Surface pixels to a position in the picture, where 0 to 1 is inside it.
export function toPicture(at: Point, view: View, surface: Size, picture: Size, below = 0): Point {
  const current = settle(view, surface, picture, below);
  const size = pictureSize(current.scale, surface, picture);
  return { x: (at.x - current.x) / size.width, y: (at.y - current.y) / size.height };
}
export const inside = ({ x, y }: Point) => x >= 0 && x <= 1 && y >= 0 && y <= 1;
