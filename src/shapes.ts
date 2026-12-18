// FROZEN. The whole art direction: cut paper with a dark plum outline. SVG path strings, drawn with Path2D.
// Hands: the wrist is at (0,0) and the fingers point along +x. Towers and things: the centre is at (0,0).

import type { HandType, TowerType } from './data.ts';

export const INK = '#3a2230';
export const COLORS = {
  linen: '#f4ebdd', linenShade: '#e6d8c3', beet: '#8e1b3a', beetLight: '#c2385b', pine: '#1f4d3a', pineLight: '#3f7d5f',
  mustard: '#e0a526', night: '#1b2a4a', nightDeep: '#0e1730', wood: '#b9814d', woodDark: '#8a5a32', room: '#4a2a26',
  white: '#fffaf0', skin: '#f0c19c', plum: '#6b3f74', sky: '#5b8fb9', dough: '#f7e3b4', doughShade: '#dfbf83',
} as const;

/** System fonts whose digits are all one height. Not Georgia: its old-style digits turn "60.0s" into "6o.os". */
export const FONT = '"Palatino Linotype", Palatino, "Noto Serif", "Times New Roman", serif';

/** One path. Give `fill`, or `stroke` with its width `w`, or both. Ends and corners are round. */
export interface Layer { d: string; fill?: string; stroke?: string; w?: number; dash?: readonly number[] }
export type Shape = readonly Layer[];

const C = COLORS;
/** Fat lines with one common outline: fingers, tails, handles. */
const limbs = (lines: readonly [d: string, w: number][], color: string): Layer[] => [
  ...lines.map(([d, w]) => ({ d, stroke: INK, w: w + 5 })), ...lines.map(([d, w]) => ({ d, stroke: color, w })),
];
const circle = (x: number, y: number, r: number): string => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;

export interface HandArt {
  /** Width of the sleeve. */
  width: number;
  /** The sleeve, stroked along the lane from back to front: outline, wool, then the pattern as dashes. */
  sleeve: readonly { stroke: string; w: number; dash?: readonly number[]; offset?: number; cap?: CanvasLineCap }[];
  hand: Shape;
}

export const HAND_ART: Readonly<Record<HandType, HandArt>> = {
  // Small, chubby, spread fingers, jam on the thumb, a plaster. Yellow and blue stripes.
  kid: {
    width: 20,
    sleeve: [
      { stroke: INK, w: 25 }, { stroke: C.mustard, w: 20 }, { stroke: C.sky, w: 20, dash: [9, 11], cap: 'butt' },
    ],
    hand: [
      ...limbs([['M10 0L12 0', 20], ['M14 -7L25 -13', 7.5], ['M17 -2L31 -4', 7.5], ['M16 4L29 7', 7.5], ['M9 8L15 18', 7.5]], C.skin),
      { d: 'M13 15.5L17 20', stroke: C.beetLight, w: 6 },
      { d: 'M21 -3L26 -3.8', stroke: C.white, w: 8 }, { d: 'M23.5 -3.4L23.6 -3.4', stroke: C.beetLight, w: 2 },
      { d: 'M-5 -11L-5 11', stroke: INK, w: 10 }, { d: 'M-5 -10L-5 10', stroke: C.beetLight, w: 5.5 },
    ],
  },
  // Broad and square, two fingers already reaching, a gold watch. Green jumper with a white zigzag.
  uncle: {
    width: 30,
    sleeve: [
      { stroke: INK, w: 35 }, { stroke: C.pine, w: 30 }, { stroke: C.white, w: 18, dash: [4, 14], cap: 'butt' },
      { stroke: C.pine, w: 9 }, { stroke: C.beetLight, w: 6, dash: [0.1, 18], offset: 9, cap: 'round' },
    ],
    hand: [
      ...limbs([['M12 -5L18 -5M12 5L18 5', 20], ['M24 -10L43 -12', 9.5], ['M26 0L48 -1', 9.5], ['M24 9L34 10', 9.5], ['M14 13L27 24', 9.5]], C.skin),
      { d: 'M40 -11.8L43 -12.1M45 -1L48 -1.1', stroke: '#fbe3cf', w: 5 },
      { d: 'M-2 -15L-2 15', stroke: INK, w: 13 }, { d: 'M-2 -14L-2 14', stroke: C.woodDark, w: 8 },
      { d: circle(-2, 0, 9), fill: C.mustard, stroke: INK, w: 2.5 }, { d: circle(-2, 0, 5.5), fill: C.white },
      { d: 'M-2 -3.5L-2 0L1 1.5', stroke: INK, w: 1.6 },
    ],
  },
  // An oven mitt: one fat mitten and a thumb, quilted, with a hanging loop. Brown cardigan with cable dots.
  grandpa: {
    width: 30,
    sleeve: [
      { stroke: INK, w: 35 }, { stroke: C.woodDark, w: 30 }, { stroke: C.wood, w: 22, dash: [0.1, 13], cap: 'round' },
      { stroke: C.woodDark, w: 11, dash: [0.1, 13], cap: 'round' },
    ],
    hand: [
      { d: 'M-4 -19C10 -23 34 -23 46 -14C56 -6 54 8 44 13C38 16 32 16 28 16C30 24 26 33 17 32C8 31 6 22 2 18L-4 18Z', fill: C.beet, stroke: INK, w: 3 },
      { d: 'M8 -19L40 13M22 -20L49 6M2 -11L28 15M34 -19L6 12M46 -13L22 14', stroke: C.beetLight, w: 1.8 },
      { d: 'M13 24C15 27 19 27 21 24', stroke: C.beetLight, w: 1.8 },
      { d: 'M-5 -21L-5 21', stroke: INK, w: 15 }, { d: 'M-5 -20L-5 20', stroke: C.white, w: 10 },
      { d: 'M-5 -17L-5 18', stroke: C.mustard, w: 3, dash: [0.1, 7] },
      { d: 'M-8 22C-16 30 -4 34 -3 24', stroke: INK, w: 3 },
    ],
  },
  // A fork in front, red nails, a ring. The thickest sleeve: a bobbly purple wool one.
  auntie: {
    width: 40,
    sleeve: [
      { stroke: INK, w: 47, dash: [0.1, 15], cap: 'round' }, { stroke: INK, w: 41 },
      { stroke: C.plum, w: 42, dash: [0.1, 15], cap: 'round' }, { stroke: C.plum, w: 36 },
      { stroke: '#9a6ba3', w: 24, dash: [0.1, 15], offset: 7, cap: 'round' }, { stroke: C.plum, w: 15, dash: [0.1, 15], offset: 7, cap: 'round' },
    ],
    hand: [
      { d: 'M14 -3L52 -3M52 -3C60 -3 56 -12 64 -12L78 -12M52 -3C60 -3 56 6 64 6L78 6M54 -3L78 -3', stroke: INK, w: 8 },
      { d: 'M14 -3L52 -3M52 -3C60 -3 56 -12 64 -12L78 -12M52 -3C60 -3 56 6 64 6L78 6M54 -3L78 -3', stroke: '#d9dde2', w: 3.6 },
      ...limbs([['M9 -2L16 -1', 21], ['M20 -9L38 -10', 7.5], ['M22 -2L41 -2', 7.5], ['M20 6L37 6', 7.5], ['M12 11L27 17', 7.5]], '#f3cdb0'),
      { d: 'M37 -10L40 -10M40 -2L43 -2M36 6L39 6M25.5 16.4L28 17.4', stroke: C.beet, w: 6 },
      { d: 'M28 -6L28 2', stroke: C.mustard, w: 4 }, { d: circle(28, -2, 3.6), fill: C.pineLight, stroke: INK, w: 1.6 },
      { d: 'M-5 -18L-5 18', stroke: INK, w: 15 }, { d: 'M-5 -17L-5 17', stroke: '#9a6ba3', w: 10 },
      { d: 'M-5 -15L-5 16', stroke: C.plum, w: 10, dash: [2, 5] },
    ],
  },
};

export const TOWER_ART: Readonly<Record<TowerType, Shape>> = {
  // Babcia's wooden spoon, with a red ribbon.
  spoon: [
    ...limbs([['M4 5L21 24', 7]], C.wood),
    { d: 'M-21 -22C-12 -31 4 -22 8 -10C11 -1 5 7 -4 5C-17 2 -29 -13 -21 -22Z', fill: C.wood, stroke: INK, w: 3 },
    { d: 'M-17 -18C-11 -24 1 -17 4 -8C6 -2 2 2 -4 1C-13 -1 -22 -12 -17 -18Z', fill: C.woodDark },
    { d: 'M-13 -16C-9 -18 -4 -15 -1 -11', stroke: '#d9a878', w: 2.5 },
    { d: 'M9 17L17 9', stroke: INK, w: 8 }, { d: 'M9.5 16.5L16.5 9.5', stroke: C.beetLight, w: 4.5 },
  ],
  // A bowl of hot beetroot soup with two small dumplings and a swirl of steam.
  soup: [
    { d: 'M-30 -4L-24 -4M24 -4L30 -4', stroke: INK, w: 13 }, { d: 'M-30 -4L-24 -4M24 -4L30 -4', stroke: C.white, w: 8 },
    { d: circle(0, 0, 26), fill: C.white, stroke: INK, w: 3 },
    { d: circle(0, 0, 23), stroke: C.sky, w: 2.4, dash: [0.1, 6] },
    { d: circle(0, 0, 19.5), fill: C.beet, stroke: INK, w: 2 },
    { d: 'M-13 -8C-9 -15 2 -17 9 -13', stroke: C.beetLight, w: 3 },
    { d: 'M-12 4C-12 -3 -2 -3 -2 4C-4 8 -10 8 -12 4Z', fill: C.dough, stroke: INK, w: 2 },
    { d: 'M3 10C2 3 11 1 13 7C12 12 6 14 3 10Z', fill: C.dough, stroke: INK, w: 2 },
    { d: 'M2 -4C-2 -9 8 -11 4 -17', stroke: C.white, w: 2.6 },
  ],
  // A very heavy cat, asleep, seen from above.
  cat: [
    ...limbs([['M17 13C30 10 30 -8 19 -13', 8]], '#d98a3d'),
    { d: 'M-5 -20C13 -24 27 -11 25 6C23 22 5 28 -9 23C-24 18 -27 4 -22 -7C-19 -14 -13 -18 -5 -20Z', fill: '#d98a3d', stroke: INK, w: 3 },
    { d: 'M8 -15C13 -9 14 -4 12 1M16 -10C19 -5 20 0 18 5M2 -17C6 -12 7 -8 6 -4', stroke: '#b4652a', w: 3.4 },
    { d: 'M-25 -5L-25 -19L-15 -13L-6 -13L3 -18L3 -4C5 8 -3 15 -11 15C-20 15 -27 7 -25 -5Z', fill: '#e8a45a', stroke: INK, w: 3 },
    { d: 'M-20 0C-18 3 -15 3 -13 0M-9 0C-7 3 -4 3 -2 0', stroke: INK, w: 2.2 },
    { d: 'M-12.5 5L-9.5 5L-11 7Z', fill: C.beetLight, stroke: C.beetLight, w: 1.5 },
    { d: 'M-11 7C-12 10 -15 10 -16 8M-11 7C-10 10 -7 10 -6 8', stroke: INK, w: 1.6 },
    { d: 'M-12 -11L-12 -6M-9 -11L-9 -6', stroke: '#b4652a', w: 2.4 },
  ],
  // One indignant carp.
  carp: [
    { d: 'M17 0C24 -5 27 -14 31 -15C33 -9 30 -4 29 0C30 4 33 10 31 15C27 14 24 6 17 0Z', fill: C.mustard, stroke: INK, w: 3 },
    { d: 'M-6 -13C-1 -23 10 -20 12 -11Z', fill: C.mustard, stroke: INK, w: 3 }, { d: 'M-2 13C1 21 8 20 9 11Z', fill: C.mustard, stroke: INK, w: 3 },
    { d: 'M-30 1C-26 -11 -10 -17 4 -13C13 -11 19 -5 22 0C19 6 12 12 3 14C-10 17 -25 12 -30 1Z', fill: C.pineLight, stroke: INK, w: 3 },
    { d: 'M-11 -13C-5 -6 -5 6 -11 13', stroke: INK, w: 2.2 },
    { d: 'M0 -7C3 -5 3 -2 0 0M7 -6C10 -4 10 -1 7 1M0 3C3 5 3 8 0 10M7 4C9 5 9 7 7 9M13 -2C15 -1 15 2 13 3', stroke: '#a9d3b4', w: 2.4 },
    { d: circle(-18, -3, 5), fill: C.white, stroke: INK, w: 2 }, { d: circle(-19, -2, 2), fill: INK },
    { d: 'M-24 -10L-13 -7', stroke: INK, w: 3 }, { d: 'M-29 4C-26 4 -24 5 -22 8', stroke: INK, w: 2.4 },
  ],
};

/** A half moon with a crimped edge. About 26 units wide. */
export const PIEROG: Shape = [
  { d: 'M-13 4C-13 -9 13 -9 13 4C12 8 9 6 7.5 8C5.5 10 3.5 7 0 8.5C-3.5 7 -5.5 10 -7.5 8C-9 6 -12 8 -13 4Z', fill: C.dough, stroke: INK, w: 2.4 },
  { d: 'M-9 3.5C-5 5.5 5 5.5 9 3.5', stroke: C.doughShade, w: 2 }, { d: 'M-6 -2C-3 -4 1 -4.5 4 -3.5', stroke: C.white, w: 2 },
];

export const PLATE_ART: Shape = [
  { d: circle(0, 5, 76), fill: '#3a223033' }, { d: circle(0, 0, 74), fill: C.white, stroke: INK, w: 3.5 },
  { d: circle(0, 0, 66), stroke: C.sky, w: 5, dash: [0.1, 10.37] }, { d: circle(0, 0, 60), stroke: C.sky, w: 1.8 },
];

/** An empty slot: a crocheted doily with a plus. */
export const SLOT_ART: Shape = [
  { d: circle(0, 0, 28), stroke: C.white, w: 11, dash: [0.1, 12.57] }, { d: circle(0, 0, 27), fill: C.white, stroke: C.linenShade, w: 2 },
  { d: circle(0, 0, 21), stroke: C.beetLight, w: 1.8, dash: [3, 3.6] }, { d: 'M-7 0L7 0M0 -7L0 7', stroke: C.beet, w: 4 },
];

export const STAR: Shape = [
  { d: 'M0 -22C2 -6 6 -2 22 0C6 2 2 6 0 22C-2 6 -6 2 -22 0C-6 -2 -2 -6 0 -22Z', fill: '#ffe9a8' },
  { d: 'M0 -11C1 -3 3 -1 11 0C3 1 1 3 0 11C-1 3 -3 1 -11 0C-3 -1 -1 -3 0 -11Z', fill: '#ffffff' },
];
