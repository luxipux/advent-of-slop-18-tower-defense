// FROZEN. Where everything is, in stage units. The stage is a 400 x 640 portrait rectangle, scaled to fit the screen.

import type { Lane, Slot } from './data.ts';

export const STAGE = { w: 400, h: 640 } as const;
export const WINDOW = { x: 20, y: 8, w: 360, h: 92 } as const; // the night sky, the clock and the star
export const TABLE = { x: 6, y: 112, w: 388, h: 520, r: 26 } as const;
export const PLATE = { x: 200, y: 372, r: 74 } as const;

export interface Point { x: number; y: number }
type Curve = readonly [Point, Point, Point]; // quadratic: start, control, end. The end is the wrist at progress 1.

/** The left lanes. The right lanes are their mirror image: 5 = mirror of 0, 4 of 1, 3 of 2. */
const LEFT: readonly [Curve, Curve, Curve] = [
  [{ x: -44, y: 182 }, { x: 92, y: 188 }, { x: 140, y: 302 }],
  [{ x: -44, y: 382 }, { x: 40, y: 358 }, { x: 112, y: 372 }],
  [{ x: -44, y: 566 }, { x: 92, y: 560 }, { x: 140, y: 444 }],
];
const mirror = (c: Curve): Curve => [
  { x: STAGE.w - c[0].x, y: c[0].y }, { x: STAGE.w - c[1].x, y: c[1].y }, { x: STAGE.w - c[2].x, y: c[2].y },
];

export const LANE_CURVES: Readonly<Record<Lane, Curve>> = {
  0: LEFT[0], 1: LEFT[1], 2: LEFT[2], 3: mirror(LEFT[2]), 4: mirror(LEFT[1]), 5: mirror(LEFT[0]),
};

/** Slot circles have a radius of 31 units. The tap target is 40 units. */
export const SLOT_RADIUS = 31;
export const SLOT_TAP_RADIUS = 40;
export const SLOT_POS: Readonly<Record<Slot, Point>> = {
  0: { x: 58, y: 276 }, 1: { x: 58, y: 474 }, 2: { x: 200, y: 548 },
  3: { x: 342, y: 474 }, 4: { x: 342, y: 276 }, 5: { x: 200, y: 196 },
};

/** The wrist at this progress, and the direction in which the hand points. */
export function laneAt(lane: Lane, p: number): Point & { angle: number } {
  const [a, b, c] = LANE_CURVES[lane];
  const q = 1 - p;
  const dx = 2 * q * (b.x - a.x) + 2 * p * (c.x - b.x);
  const dy = 2 * q * (b.y - a.y) + 2 * p * (c.y - b.y);
  return { x: q * q * a.x + 2 * q * p * b.x + p * p * c.x, y: q * q * a.y + 2 * q * p * b.y + p * p * c.y, angle: Math.atan2(dy, dx) };
}

/** Twelve places on the plate. Pieróg number i disappears first when i is high. */
export const PIEROGI_POS: readonly (Point & { angle: number })[] = [
  ...[0, 1, 2].map((i) => { const a = (i / 3) * Math.PI * 2 - Math.PI / 2; return { x: PLATE.x + Math.cos(a) * 17, y: PLATE.y + Math.sin(a) * 17, angle: a + Math.PI / 2 }; }),
  ...[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => { const a = (i / 9) * Math.PI * 2 - Math.PI / 2; return { x: PLATE.x + Math.cos(a) * 47, y: PLATE.y + Math.sin(a) * 47, angle: a + Math.PI / 2 }; }),
];
