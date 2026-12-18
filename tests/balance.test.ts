import test from 'node:test';
import assert from 'node:assert/strict';
import { LANES, SLOT_LANES, SLOTS, START_PIEROGI, TOWERS, WAVES } from '../src/data.ts';
import type { Slot, TowerType } from '../src/data.ts';
import { FixedClock, canPlace, move, newGame, place, step, ticks, towerAt } from '../src/sim.ts';
import type { Game } from '../src/sim.ts';
import { beginner, careful, franticJuggler, play, script, setup, sharpJuggler } from '../src/bots.ts';
import type { Action, Setup } from '../src/bots.ts';

const score = (g: Game): number => (g.status === 'won' ? g.pierogi : 0);
const BEST: Setup = ['spoon', 'spoon', 'spoon', 'soup', 'spoon', null];

/** The best score of all set-ups which use only these towers. */
function bestOf(types: readonly TowerType[]): number {
  const options = [null, ...types];
  let best = 0;
  for (let i = 0; i < options.length ** 6; i++) {
    let x = i;
    const s = SLOTS.map(() => { const t = options[x % options.length]!; x = Math.floor(x / options.length); return t; });
    best = Math.max(best, score(play(setup(s, 0)).game));
  }
  return best;
}

test('the slot map: each slot guards two neighbours, each lane has two slots', () => {
  assert.deepEqual(SLOT_LANES, { 0: [0, 1], 1: [1, 2], 2: [2, 3], 3: [3, 4], 4: [4, 5], 5: [5, 0] });
  for (const lane of LANES) assert.equal(SLOTS.filter((s) => SLOT_LANES[s].includes(lane)).length, 2);
});

test('a tower never touches a lane outside its slot', () => {
  for (const slot of SLOTS) for (const type of ['spoon', 'cat', 'carp'] as const) {
    const { events } = play(script([{ at: 0, do: 'place', slot, type }]), WAVES, 999);
    const touched = events.flatMap(({ e }) => (e.kind === 'hit' || e.kind === 'hold' ? [e.hand.lane] : []));
    assert.ok(touched.length > 0 && touched.every((l) => SLOT_LANES[slot].includes(l)));
  }
});

test('no towers: lost at 43 s', () => {
  const { game } = play(() => {});
  assert.equal(game.status, 'lost');
  assert.ok(game.tick >= ticks(42) && game.tick <= ticks(44));
});

test('a good mixed set-up wins with 7 pierogi', () => {
  const { game } = play(setup(BEST));
  assert.equal(game.status, 'won');
  assert.equal(game.tick, ticks(60));
  assert.equal(game.pierogi, 7);
});

test('no single tower type is enough for a good score', () => {
  assert.ok(bestOf(['spoon']) <= 5);
  assert.ok(bestOf(['carp']) <= 3);
  assert.equal(bestOf(['soup']), 0);
  assert.equal(bestOf(['cat']), 0);
});

test('playing for time with cats and soup alone never wins', () => assert.equal(bestOf(['soup', 'cat']), 0));

test('moving is free, takes 1.5 s and freezes the cooldown', () => {
  const g = newGame([{ at: 0.02, type: 'auntie', lane: 0 }, { at: 0.02, type: 'auntie', lane: 3 }]);
  place(g, 0, 'carp');
  let hits = step(g).filter((e) => e.kind === 'hit').length;
  while (hits === 0) hits += step(g).filter((e) => e.kind === 'hit').length;
  const before = { pierogi: g.pierogi, spent: g.spent, cooldown: towerAt(g, 0)!.cooldown };
  assert.ok(move(g, 0, 3));
  assert.equal(g.pierogi, before.pierogi);
  assert.equal(g.spent, before.spent);
  for (let i = 0; i < ticks(1.5); i++) assert.equal(step(g).filter((e) => e.kind === 'hit').length, 0);
  assert.equal(towerAt(g, 3)!.cooldown, before.cooldown);
  assert.equal(move(g, 3, 3), false);
});

test('juggler 1 (moves all the time) does worse than standing still', () => {
  for (const s of [BEST, ['carp', null, 'spoon', null, 'spoon', null], ['spoon', 'cat', null, 'spoon', null, 'carp'],
    ['spoon', null, 'spoon', 'carp', 'spoon', null]] as Setup[]) {
    const juggled = play(franticJuggler(s)).game;
    assert.ok(juggled.moves > 20);
    assert.ok(score(juggled) <= score(play(setup(s)).game));
  }
});

test('juggler 1: a carried carp does not slap more often', () => {
  const s: Setup = ['carp', null, null, null, null, null];
  const slaps = (r: ReturnType<typeof play>): number => r.events.filter(({ e }) => e.kind === 'hit').length;
  assert.ok(slaps(play(franticJuggler(s), WAVES, 999)) <= slaps(play(setup(s), WAVES, 999)));
});

test('juggler 2 (sees the future) cannot replace towers with moves', () => {
  const at = (pairs: [Slot, TowerType][]): Setup => SLOTS.map((s) => pairs.find(([p]) => p === s)?.[1] ?? null);
  const types: TowerType[] = ['spoon', 'soup', 'cat', 'carp'];
  for (const t of types) assert.equal(score(sharpJuggler(at([[0, t]])).game), 0, `one ${t}`);
  // Every pair of types. The slots hardly matter for a juggler.
  for (const a of types) for (const b of types) {
    assert.ok(score(sharpJuggler(at([[0, a], [3, b]]), 1, 25).game) <= 2, `${a} + ${b}`);
  }
  // The strongest starts found by the full search of 1280 set-ups of three.
  for (const s of [at([[0, 'spoon'], [1, 'spoon'], [2, 'soup']]), at([[0, 'spoon'], [1, 'spoon'], [4, 'soup']])]) {
    assert.ok(score(sharpJuggler(s, 1, 25).game) <= 7);
  }
});

test('the juggler cheats with legal moves only: its list replays to the same score', () => {
  const s: Setup = ['spoon', 'spoon', 'soup', null, null, null];
  const r = sharpJuggler(s, 1, 25);
  const first: Action[] = s.flatMap((type, slot) => (type ? [{ at: 0, do: 'place' as const, slot: slot as Slot, type }] : []));
  const again = play(script([...first, ...r.moves])).game;
  assert.equal(score(again), score(r.game));
  assert.equal(again.spent, 3);
});

test('finale: five hands reach an open plate between 57 and 59.5 s, and all of them still have time to steal', () => {
  const { events } = play(() => {}, WAVES, 999);
  const late = events.filter(({ at, e }) => e.kind === 'grab' && at >= 57);
  assert.equal(late.length, 5);
  assert.ok(late.every(({ at }) => at <= 59.5));
  assert.ok(late.at(-1)!.at >= 59);
  assert.equal(events.filter(({ at, e }) => e.kind === 'stolen' && at >= 57 && at < 60).length, 5);
});

test('finale: a well defended run still has a hand near the plate after 57 s', () => {
  for (const every of [1, 1.5, 2, 2.5, 3, 4]) {
    for (const o of [['spoon', null, null, 'spoon', null, null], ['carp', null, null, 'spoon', null, null]] as Setup[]) {
      const r = play(careful(every, o));
      assert.equal(r.game.status, 'won');
      assert.ok(r.peakLate >= 0.6, `every ${every}: ${r.peakLate}`);
    }
  }
});

test('learning curve: guessing loses, knowing the roles wins more than it loses', () => {
  const wins = (knows: boolean): number => {
    let n = 0;
    for (let seed = 0; seed < 300; seed++) if (play(beginner(seed, knows)).game.status === 'won') n++;
    return n / 300;
  };
  assert.ok(wins(false) < 0.15);
  const roles = wins(true);
  assert.ok(roles > 0.45 && roles < 0.8, `${roles}`);
});

test('the last pieróg is not for sale, and the books balance', () => {
  const g = newGame(WAVES, 2);
  assert.ok(place(g, 0, 'spoon'));
  assert.equal(canPlace(g, 1), false);
  for (let seed = 0; seed < 50; seed++) {
    const r = play(beginner(seed)).game;
    assert.equal(r.pierogi + r.spent + r.stolen, START_PIEROGI);
    assert.equal(r.pierogi === 0, r.status === 'lost');
  }
});

test('one hand per lane at a time', () => {
  const g = newGame(WAVES, 999);
  while (g.status === 'playing') {
    step(g);
    assert.equal(new Set(g.hands.map((h) => h.lane)).size, g.hands.length);
  }
});

test('the same game at 30, 60 and 144 frames per second', () => {
  const runAt = (fps: number): string => {
    const g = newGame();
    const bot = careful(1.5);
    const clock = new FixedClock();
    const log: string[] = [];
    while (g.status === 'playing') {
      for (let n = clock.ticksFor(1000 / fps); n > 0 && g.status === 'playing'; n--) {
        bot(g);
        for (const e of step(g)) log.push(`${g.tick} ${e.kind}`);
      }
    }
    return log.join('\n') + g.pierogi;
  };
  assert.equal(runAt(30), runAt(60));
  assert.equal(runAt(30), runAt(144));
});

test('two soups do not add up', () => {
  const arrival = (slots: Slot[]): number => {
    const r = play(script(slots.map((slot) => ({ at: 0, do: 'place' as const, slot, type: 'soup' as const }))),
      [{ at: 2, type: 'uncle', lane: 1 }]);
    return r.events.find(({ e }) => e.kind === 'grab')!.at;
  };
  assert.equal(arrival([0]), arrival([0, 1]));
  assert.ok(Math.abs(arrival([0]) - (2 + 10 / TOWERS.soup.speed)) < 0.1);
});
