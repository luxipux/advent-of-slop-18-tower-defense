// FROZEN. Headless players for the balance tests. The page does not import this file.

import { HANDS, SLOT_LANES, SLOTS } from './data.ts';
import type { HandType, Slot, TowerType, Wave } from './data.ts';
import { canMove, move, newGame, place, step, ticks } from './sim.ts';
import type { Game, GameEvent } from './sim.ts';

export type Action =
  | { at: number; do: 'place'; slot: Slot; type: TowerType }
  | { at: number; do: 'move'; from: Slot; to: Slot };

export type Bot = (g: Game) => void;

export interface Result { game: Game; events: { at: number; e: GameEvent }[]; peakLate: number }

/** Plays one run. The bot is asked before every tick. */
export function play(bot: Bot, waves?: readonly Wave[], pierogi?: number): Result {
  const game = newGame(waves, pierogi);
  const events: Result['events'] = [];
  let peakLate = 0;
  while (game.status === 'playing') {
    bot(game);
    for (const e of step(game)) events.push({ at: game.tick / 50, e: structuredClone(e) });
    if (game.tick >= ticks(57)) {
      for (const h of game.hands) if (h.phase === 'reach' || h.phase === 'grab') peakLate = Math.max(peakLate, h.progress);
    }
  }
  return { game, events, peakLate };
}

/** A fixed list of timed actions. */
export function script(actions: readonly Action[]): Bot {
  const left = [...actions].sort((a, b) => a.at - b.at);
  return (g) => {
    while (left[0] && ticks(left[0].at) <= g.tick) {
      const a = left.shift()!;
      const ok = a.do === 'place' ? place(g, a.slot, a.type) : move(g, a.from, a.to);
      if (!ok) throw new Error(`illegal action at ${a.at}: ${JSON.stringify(a)}`);
    }
  };
}

export type Setup = readonly (TowerType | null)[]; // by slot

/** Places a set-up, one tower per `gap` seconds, like a quick human. Never touches it again. */
export const setup = (s: Setup, gap = 0.8): Bot =>
  script(s.map((type, slot) => ({ type, slot })).filter((x) => x.type)
    .map((x, i) => ({ at: i * gap, do: 'place' as const, slot: x.slot as Slot, type: x.type! })));

const then = (first: Bot, second: Bot): Bot => (g) => { first(g); second(g); };

/** Juggler 1: moves every tower to the next free slot the moment it can. Hopes that the break is an exploit. */
export const franticJuggler = (s: Setup): Bot => then(setup(s), (g) => {
  if (g.tick < ticks(5)) return;
  for (const t of [...g.towers]) {
    for (let i = 1; i < 6; i++) {
      const to = ((t.slot + i) % 6) as Slot;
      if (canMove(g, t.slot, to)) { move(g, t.slot, to); break; }
    }
  }
});

const clone = (g: Game): Game => ({
  ...g, towers: g.towers.map((t) => ({ ...t })), hands: g.hands.map((h) => ({ ...h })), queue: [...g.queue],
});

/** How good a position looks: pierogi in hand, minus the danger on its way. */
function value(g: Game): number {
  if (g.status === 'lost') return g.tick / 50 - 1000;
  let danger = 0;
  for (const h of g.hands) {
    if (h.phase !== 'reach' && h.phase !== 'grab') continue;
    const def = HANDS[h.type];
    danger += def.takes * (0.35 * h.progress + 0.65 * h.progress * (h.nerve / def.nerve) + 0.2 * (h.nerve / def.nerve));
  }
  return g.pierogi * 10 - danger * 6;
}

/**
 * Juggler 2: cheats. Every `every` seconds it tries each legal move, keeps the `width` best positions and goes on from
 * all of them, up to the end of the run. It sees the future and never misses a click, so its result is a ceiling for
 * "just keep moving", far above any human. Returns the best final position, with its list of moves.
 */
export function sharpJuggler(s: Setup, every = 1, width = 40): { game: Game; moves: Action[] } {
  type Node = { g: Game; moves: Action[]; v: number };
  const start = newGame();
  s.forEach((type, slot) => { if (type) place(start, slot as Slot, type); });
  let beam: Node[] = [{ g: start, moves: [], v: 0 }];
  const chunk = ticks(every);
  while (beam[0]!.g.status === 'playing') {
    const next = new Map<string, Node>();
    const push = (g: Game, moves: Action[]): void => {
      for (let i = 0; i < chunk; i++) step(g);
      const key = JSON.stringify([g.pierogi, g.towers.map((t) => [t.type, t.slot, t.busy, t.cooldown]).sort(),
        g.hands.map((h) => [h.lane, h.phase, Math.round(h.progress * 1000), h.nerve])]);
      if (!next.has(key)) next.set(key, { g, moves, v: value(g) });
    };
    for (const n of beam) {
      if (n.g.status !== 'playing') continue;
      for (const t of n.g.towers) {
        for (const to of SLOTS) {
          if (!canMove(n.g, t.slot, to)) continue;
          const c = clone(n.g);
          move(c, t.slot, to);
          push(c, [...n.moves, { at: n.g.tick / 50, do: 'move', from: t.slot, to }]);
        }
      }
      push(clone(n.g), n.moves);
    }
    beam = [...next.values()].sort((a, b) => b.v - a.v).slice(0, width);
  }
  return { game: beam[0]!.g, moves: beam[0]!.moves };
}

/** Small seeded random numbers, so that each test run is the same. */
export function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TYPES: readonly TowerType[] = ['spoon', 'soup', 'cat', 'carp'];
const COUNTER: Readonly<Record<HandType, TowerType>> = { kid: 'spoon', uncle: 'spoon', grandpa: 'spoon', auntie: 'carp' };
const guardsLane = (slot: Slot, lane: number): boolean => SLOT_LANES[slot].some((l) => l === lane);

/**
 * A first-time player: one action every 2 to 4 s. Sees a hand past a third of the way with no tower next to it and
 * puts a tower there, or moves one when the plate is down to 5. Picks the tower at random, or, when `knowsRoles`, the
 * one that its button recommends against that hand.
 */
export function beginner(seed: number, knowsRoles = false): Bot {
  const rnd = random(seed);
  let next = 0;
  return (g) => {
    if (g.tick < next) return;
    next = g.tick + ticks(2 + 2 * rnd());
    const alone = g.hands.filter((h) => h.phase === 'reach' && h.progress > 0.33
      && !g.towers.some((t) => guardsLane(t.slot, h.lane))).sort((a, b) => b.progress - a.progress)[0];
    const lane = alone?.lane ?? (g.tick === 0 ? 1 : undefined);
    if (lane === undefined) return;
    const free = SLOTS.filter((s) => guardsLane(s, lane) && !g.towers.some((t) => t.slot === s));
    const to = free[Math.floor(rnd() * free.length)];
    if (to === undefined) return;
    if (g.pierogi > 5) { place(g, to, knowsRoles ? COUNTER[alone?.type ?? 'uncle'] : TYPES[Math.floor(rnd() * 4)]!); return; }
    const idle = g.towers.filter((t) => t.busy === 0 && !g.hands.some((h) => guardsLane(t.slot, h.lane)))[0];
    if (idle) move(g, idle.slot, to);
  };
}

/** Pierogi stolen by the hands which are on the table now, if nobody does anything more. */
function visibleLoss(g: Game): number {
  const c = clone(g);
  c.queue = [];
  const before = c.stolen;
  const end = c.tick + ticks(20);
  while (c.status === 'playing' && c.hands.length > 0 && c.tick < end) step(c);
  return c.stolen - before;
}

/**
 * A careful player who knows the roles, sees only the hands on the table, and acts once every `every` seconds:
 * first a free move, then a purchase, and only when it saves a pieróg.
 */
export function careful(every = 1.5, opening: Setup = ['spoon', null, null, 'spoon', null, null]): Bot {
  let next = ticks(3);
  return then(setup(opening), (g) => {
    if (g.tick < next) return;
    next = g.tick + ticks(every);
    const loss = visibleLoss(g);
    if (loss === 0) return;
    let best = loss;
    let act: (() => void) | undefined;
    for (const t of g.towers) for (const to of SLOTS) {
      if (!canMove(g, t.slot, to)) continue;
      const c = clone(g);
      move(c, t.slot, to);
      const v = visibleLoss(c);
      if (v < best) { best = v; act = () => { move(g, t.slot, to); }; }
    }
    for (const to of SLOTS) for (const type of TYPES) {
      const c = clone(g);
      if (!place(c, to, type)) continue;
      const v = visibleLoss(c) + 0.9;
      if (v < best) { best = v; act = () => { place(g, to, type); }; }
    }
    act?.();
  });
}
