// FROZEN. The rules of the game, with no drawing, no sound, no clock and no randomness.
// The page calls step() 50 times per simulated second and draws what it finds in the state.

import {
  FLEE_SECONDS, GRAB_SECONDS, HANDS, LOOT_SECONDS, MOVE_COST, MOVE_SECONDS, PLACE_SECONDS, RUN_SECONDS,
  SLOT_LANES, SLOTS, START_PIEROGI, TICKS_PER_SECOND, TOWERS, TOWER_COST, WAVES,
} from './data.ts';
import type { HandType, Lane, Slot, TowerType, Wave } from './data.ts';

export const ticks = (seconds: number): number => Math.round(seconds * TICKS_PER_SECOND);

export type HandPhase = 'reach' | 'grab' | 'flee' | 'loot';

export interface Hand {
  id: number;
  type: HandType;
  lane: Lane;
  phase: HandPhase;
  /** 0 at the table edge, 1 at the plate. */
  progress: number;
  nerve: number;
  /** Ticks left in grab, flee or loot. */
  timer: number;
  /** Ticks for which a cat still holds this hand. */
  held: number;
  /** Pierogi in this hand (phase 'loot'). */
  loot: number;
}

export interface Tower {
  id: number;
  type: TowerType;
  slot: Slot;
  /** Ticks until it can act again. Frozen while the tower is carried. */
  cooldown: number;
  /** Ticks until it works: after placing or moving. 0 means it is working. */
  busy: number;
}

export type GameEvent =
  | { kind: 'spawn'; hand: Hand }
  | { kind: 'hit'; tower: Tower; hand: Hand; damage: number }
  | { kind: 'hold'; tower: Tower; hand: Hand }
  | { kind: 'beaten'; hand: Hand }
  | { kind: 'grab'; hand: Hand }
  | { kind: 'stolen'; hand: Hand; count: number }
  | { kind: 'won' }
  | { kind: 'lost'; hand: Hand };

export type Status = 'playing' | 'won' | 'lost';

export interface Game {
  tick: number;
  status: Status;
  pierogi: number;
  /** Pierogi paid for towers and pierogi stolen. START_PIEROGI = pierogi + spent + stolen. */
  spent: number;
  stolen: number;
  moves: number;
  towers: Tower[];
  hands: Hand[];
  /** Scheduled hands which have not come yet. */
  queue: Wave[];
  nextId: number;
}

export function newGame(waves: readonly Wave[] = WAVES, pierogi: number = START_PIEROGI): Game {
  return {
    tick: 0, status: 'playing', pierogi, spent: 0, stolen: 0, moves: 0, towers: [], hands: [],
    queue: waves.map((w) => ({ ...w })).sort((a, b) => a.at - b.at), nextId: 1,
  };
}

export const seconds = (g: Game): number => g.tick / TICKS_PER_SECOND;
export const towerAt = (g: Game, slot: Slot): Tower | undefined => g.towers.find((t) => t.slot === slot);
export const isFree = (g: Game, slot: Slot): boolean => !towerAt(g, slot);

/** The last pieróg is not for sale. */
export const canPlace = (g: Game, slot: Slot): boolean =>
  g.status === 'playing' && isFree(g, slot) && g.pierogi > TOWER_COST;

export function place(g: Game, slot: Slot, type: TowerType): boolean {
  if (!canPlace(g, slot)) return false;
  g.pierogi -= TOWER_COST;
  g.spent += TOWER_COST;
  g.towers.push({ id: g.nextId++, type, slot, cooldown: 0, busy: ticks(PLACE_SECONDS) });
  return true;
}

export const canMove = (g: Game, from: Slot, to: Slot): boolean => {
  const t = towerAt(g, from);
  return g.status === 'playing' && !!t && t.busy === 0 && from !== to && isFree(g, to);
};

/** Free of charge. The tower holds the new slot at once, but works only after MOVE_SECONDS, with its old cooldown. */
export function move(g: Game, from: Slot, to: Slot): boolean {
  if (!canMove(g, from, to)) return false;
  const t = towerAt(g, from)!;
  if (t.type === 'cat') for (const h of g.hands) if (guards(t, h.lane)) h.held = releasedHold(g, t, h);
  t.slot = to;
  t.busy = ticks(MOVE_SECONDS);
  g.pierogi -= MOVE_COST;
  g.moves++;
  return true;
}

const guards = (t: Tower, lane: Lane): boolean => SLOT_LANES[t.slot].includes(lane);

/** A cat that is carried away lets go, unless another cat works on the same lane. */
function releasedHold(g: Game, cat: Tower, h: Hand): number {
  return g.towers.some((o) => o !== cat && o.type === 'cat' && o.busy === 0 && guards(o, h.lane)) ? h.held : 0;
}

const reachable = (h: Hand): boolean => h.phase === 'reach' || h.phase === 'grab';

/** The reachable hand of the two lanes with the best score. Ties go to the hand that came first. */
function pick(g: Game, t: Tower, ok: (h: Hand) => boolean, score: (h: Hand) => number): Hand | undefined {
  let best: Hand | undefined;
  for (const h of g.hands) {
    if (!reachable(h) || !guards(t, h.lane) || !ok(h)) continue;
    if (!best || score(h) > score(best)) best = h;
  }
  return best;
}

function hit(g: Game, t: Tower, h: Hand, damage: number, out: GameEvent[]): void {
  h.nerve -= damage;
  out.push({ kind: 'hit', tower: t, hand: h, damage });
  if (h.nerve <= 0) {
    h.nerve = 0;
    h.phase = 'flee';
    h.timer = ticks(FLEE_SECONDS);
    h.held = 0;
    out.push({ kind: 'beaten', hand: h });
  }
}

/** One tick (1/50 s). Returns what happened, for the drawing and the sound. */
export function step(g: Game): GameEvent[] {
  const out: GameEvent[] = [];
  if (g.status !== 'playing') return out;
  g.tick++;

  // 1. New hands, in order, one per lane.
  for (let i = 0; i < g.queue.length;) {
    const w = g.queue[i]!;
    if (ticks(w.at) > g.tick) break;
    if (g.hands.some((h) => h.lane === w.lane)) { i++; continue; }
    const hand: Hand = {
      id: g.nextId++, type: w.type, lane: w.lane, phase: 'reach', progress: 0, nerve: HANDS[w.type].nerve, timer: 0,
      held: 0, loot: 0,
    };
    g.hands.push(hand);
    g.queue.splice(i, 1);
    out.push({ kind: 'spawn', hand });
  }

  // 2. Towers.
  for (const t of g.towers) {
    if (t.busy > 0) { t.busy--; continue; }
    if (t.cooldown > 0) { t.cooldown--; continue; }
    if (t.type === 'spoon') {
      const h = pick(g, t, () => true, (x) => x.progress);
      if (h) { hit(g, t, h, HANDS[h.type].wool ? TOWERS.spoon.woolDamage : TOWERS.spoon.damage, out); t.cooldown = ticks(TOWERS.spoon.cooldown) - 1; }
    } else if (t.type === 'carp') {
      const h = pick(g, t, (x) => !HANDS[x.type].quick, (x) => x.nerve);
      if (h) { hit(g, t, h, TOWERS.carp.damage, out); t.cooldown = ticks(TOWERS.carp.cooldown) - 1; }
    } else if (t.type === 'cat') {
      const h = pick(g, t, (x) => x.held === 0, (x) => x.progress);
      if (h) {
        h.held = ticks(TOWERS.cat.hold);
        out.push({ kind: 'hold', tower: t, hand: h });
        t.cooldown = ticks(TOWERS.cat.cooldown) - 1;
      }
    }
  }

  // 3. Hands.
  for (const h of g.hands) {
    const def = HANDS[h.type];
    if (h.phase === 'reach') {
      if (h.held > 0) { h.held--; continue; }
      const slow = !def.soupProof && g.towers.some((t) => t.type === 'soup' && t.busy === 0 && guards(t, h.lane));
      h.progress += (slow ? TOWERS.soup.speed : 1) / ticks(def.reach);
      if (h.progress >= 1 - 1e-9) {
        h.progress = 1;
        h.phase = 'grab';
        h.timer = ticks(GRAB_SECONDS);
        out.push({ kind: 'grab', hand: h });
      }
    } else if (h.phase === 'grab') {
      if (h.held > 0) { h.held--; continue; }
      if (--h.timer <= 0) {
        const count = Math.min(def.takes, g.pierogi);
        g.pierogi -= count;
        g.stolen += count;
        h.loot = count;
        h.phase = 'loot';
        h.timer = ticks(LOOT_SECONDS);
        out.push({ kind: 'stolen', hand: h, count });
        if (g.pierogi === 0) {
          g.status = 'lost';
          out.push({ kind: 'lost', hand: h });
          return out;
        }
      }
    } else h.timer--;
  }
  g.hands = g.hands.filter((h) => reachable(h) || h.timer > 0);

  // 4. The first star.
  if (g.tick >= ticks(RUN_SECONDS)) { g.status = 'won'; out.push({ kind: 'won' }); }
  return out;
}

export const slotsFree = (g: Game): Slot[] => SLOTS.filter((s) => isFree(g, s));
export const laneHand = (g: Game, lane: Lane): Hand | undefined => g.hands.find((h) => h.lane === lane);

/**
 * Turns frame times into whole ticks, so that 30 fps and 120 fps play the same game. Call it once per frame with the
 * time since the last frame, call step() that many times, and use `alpha` (0..1) to draw between two ticks.
 */
export class FixedClock {
  private rest = 0;
  ticksFor(frameMs: number): number {
    this.rest += Math.min(Math.max(frameMs, 0), 250) * TICKS_PER_SECOND / 1000;
    const n = Math.floor(this.rest + 1e-9);
    this.rest = Math.max(0, this.rest - n);
    return n;
  }
  get alpha(): number { return this.rest; }
  reset(): void { this.rest = 0; }
}
