// FROZEN. Every number of the game lives here. Do not change one without running `pnpm test`.
// Times are in seconds. The simulation turns them into whole ticks.

export const TICKS_PER_SECOND = 50;
export const RUN_SECONDS = 60; // the first star comes out
export const START_PIEROGI = 12; // life, money and score at once

export type Lane = 0 | 1 | 2 | 3 | 4 | 5;
export type Slot = 0 | 1 | 2 | 3 | 4 | 5;
export type TowerType = 'spoon' | 'soup' | 'cat' | 'carp';
export type HandType = 'kid' | 'uncle' | 'grandpa' | 'auntie';

export const LANES: readonly Lane[] = [0, 1, 2, 3, 4, 5];
export const SLOTS: readonly Slot[] = [0, 1, 2, 3, 4, 5];

/**
 * Lanes go round the table: 0 top left, 1 middle left, 2 bottom left, 3 bottom right, 4 middle right, 5 top right.
 * A tower guards the two lanes on either side of its slot, and nothing else. This map is the whole "range" system.
 * REQUIRED: while a slot is selected (tap or click, empty or with a tower), the page lights up BOTH lanes of this map,
 * with paintGuard() from paint.ts.
 */
export const SLOT_LANES: Readonly<Record<Slot, readonly [Lane, Lane]>> = {
  0: [0, 1], // left side, upper
  1: [1, 2], // left side, lower
  2: [2, 3], // bottom edge
  3: [3, 4], // right side, lower
  4: [4, 5], // right side, upper
  5: [5, 0], // top edge
};

export const TOWER_COST = 1; // pierogi, for every tower type
export const MOVE_COST = 0; // moving a tower is FREE, always
export const MOVE_SECONDS = 1.5; // the tower does nothing while it is carried, and its cooldown is frozen
export const PLACE_SECONDS = 0.5; // a new tower starts to work after this

export const TOWERS = {
  /** Hits the hand closest to the plate. Auntie's thick wool sleeve takes only woolDamage. */
  spoon: { damage: 2, woolDamage: 1, cooldown: 1 },
  /** Slows every hand in both lanes. Grandpa's mitt ignores it. Two soups do not add up. */
  soup: { speed: 0.5 },
  /** Lies down on the hand closest to the plate and stops it. */
  cat: { hold: 4, cooldown: 8 },
  /** Slaps the toughest hand (most nerve left). Kids are too quick for it: it never aims at them. */
  carp: { damage: 9, cooldown: 5 },
} as const;

/** nerve: hit points. reach: seconds from the table edge to the plate. takes: pierogi. */
export const HANDS: Readonly<Record<HandType, { nerve: number; reach: number; takes: number; soupProof: boolean; wool: boolean; quick: boolean }>> = {
  kid: { nerve: 5, reach: 5.5, takes: 1, soupProof: false, wool: false, quick: true },
  uncle: { nerve: 10, reach: 10, takes: 1, soupProof: false, wool: false, quick: false },
  grandpa: { nerve: 20, reach: 12, takes: 1, soupProof: true, wool: false, quick: false },
  auntie: { nerve: 24, reach: 14, takes: 2, soupProof: false, wool: true, quick: false },
};

export const GRAB_SECONDS = 0.5; // at the plate, before the pierogi are gone. The hand can still be beaten here.
export const FLEE_SECONDS = 0.6; // a beaten hand snaps back, then the lane is free
export const LOOT_SECONDS = 1.2; // a hand with pierogi pulls back, then the lane is free

export interface Wave { at: number; type: HandType; lane: Lane }

/** One hand per lane at a time: when the lane is busy, the next hand waits for it. */
export const WAVES: readonly Wave[] = [
  // 0-15 s: the uncles try their luck, one by one
  { at: 1, type: 'uncle', lane: 1 },
  { at: 4, type: 'uncle', lane: 4 },
  { at: 8, type: 'uncle', lane: 0 },
  { at: 11, type: 'uncle', lane: 3 },
  // 15-30 s: the kids are fast
  { at: 15, type: 'kid', lane: 2 },
  { at: 17, type: 'kid', lane: 5 },
  { at: 19, type: 'uncle', lane: 1 },
  { at: 22, type: 'uncle', lane: 4 },
  { at: 25, type: 'kid', lane: 0 },
  { at: 27, type: 'uncle', lane: 3 },
  // 30-45 s: the heavyweights
  { at: 30, type: 'auntie', lane: 2 },
  { at: 32, type: 'grandpa', lane: 5 },
  { at: 34, type: 'kid', lane: 1 },
  { at: 35, type: 'grandpa', lane: 0 },
  { at: 37, type: 'kid', lane: 4 },
  { at: 40, type: 'auntie', lane: 3 },
  // 45-60 s: everybody. On an open plate these five arrive at 57.2, 58.2, 58.2, 58.8 and 59.3 s. Keep this between
  // 57 and 59.5 s: earlier is a dull ending, later means a hand that cannot steal before the star any more.
  { at: 43.6, type: 'auntie', lane: 4 },
  { at: 46.2, type: 'grandpa', lane: 2 },
  { at: 47.2, type: 'uncle', lane: 5 },
  { at: 48.8, type: 'uncle', lane: 1 },
  { at: 53.8, type: 'kid', lane: 0 },
];

/** The grade on the end card, by pierogi left. The best known result is 8: four towers and nothing stolen. */
export const GRADES: readonly { min: number; title: string }[] = [
  { min: 6, title: 'Babcia nods. Once.' },
  { min: 3, title: 'A proper Christmas Eve supper' },
  { min: 1, title: 'Crumbs, but on time' },
];
