// Plain data shared between the PDF engine (in a worker) and the screens.
// Coordinates are points on the displayed page, measured from its top-left corner.

export type Point = [number, number];
export type Rect = [x0: number, y0: number, x1: number, y1: number];

/** Which edge of a line stays put when its length changes. */
export type Keep = 'left' | 'center' | 'right';

export interface TextLine {
  id: number;
  text: string;
  bbox: Rect;
  /** Start of the baseline. */
  origin: Point;
  /** Direction of the text in degrees, clockwise on screen. */
  angle: number;
  size: number;
  font: string;
  bold: boolean;
  italic: boolean;
  serif: boolean;
  mono: boolean;
  color: string;
}

export interface EditRequest {
  page: number;
  line: number;
  text: string;
  keep: Keep;
}

export type StandardFont = 'Helvetica' | 'Times-Roman' | 'Courier';

/** Added text: the distance between lines, and from the top of the box to the first baseline, in font sizes. */
export const LINE_HEIGHT = 1.2;
export const BASELINE: Record<StandardFont, number> = { Helvetica: 0.947, 'Times-Roman': 0.938, Courier: 0.866 };

export type AddedItem = {
  id: string;
  page: number;
  x: number;
  y: number;
  width: number;
  height: number;
} & (
  | { kind: 'text'; text: string; size: number; color: string; font: StandardFont }
  | { kind: 'image'; data: Uint8Array }
  | { kind: 'highlight'; color: string }
);
