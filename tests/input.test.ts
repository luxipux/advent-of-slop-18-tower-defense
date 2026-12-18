import test from 'node:test';
import assert from 'node:assert/strict';
import { SLOTS } from '../src/data.ts';
import type { Slot, TowerType } from '../src/data.ts';
import { newGame, place, step, ticks } from '../src/sim.ts';
import type { Game } from '../src/sim.ts';
import { tap } from '../src/input.ts';

/** A game with a spoon on slot 0 and a cat on slot 3, both ready to work. */
function game(): Game {
  const g = newGame();
  place(g, 0, 'spoon');
  place(g, 3, 'cat');
  for (let i = 0; i < ticks(0.6); i++) step(g);
  return g;
}
const slot = (s: Slot) => ({ kind: 'slot', slot: s }) as const;
const dock = (type: TowerType) => ({ kind: 'dock', type }) as const;
const EMPTY: Slot[] = [1, 2, 4, 5];

test('nothing selected: any slot, empty or with a tower, is selected by one tap', () => {
  for (const s of SLOTS) assert.deepEqual(tap(null, slot(s), game()), { selected: s });
});

test('an empty doily is selected and a dock tower is tapped: place it, select nothing', () => {
  for (const s of EMPTY) for (const type of ['spoon', 'soup', 'cat', 'carp'] as const) {
    assert.deepEqual(tap(s, dock(type), game()), { selected: null, command: { do: 'place', slot: s, type } });
  }
});

test('an empty doily is selected and another slot is tapped: select that one', () => {
  for (const a of EMPTY) for (const b of SLOTS) if (a !== b) assert.deepEqual(tap(a, slot(b), game()), { selected: b });
});

test('a tower is selected and an empty doily is tapped: move, select nothing', () => {
  for (const from of [0, 3] as const) for (const to of EMPTY) {
    assert.deepEqual(tap(from, slot(to), game()), { selected: null, command: { do: 'move', from, to } });
  }
});

test('a tower is selected and another tower is tapped: select that one', () => {
  assert.deepEqual(tap(0, slot(3), game()), { selected: 3 });
  assert.deepEqual(tap(3, slot(0), game()), { selected: 0 });
});

test('the same slot, the bare table and Escape select nothing', () => {
  for (const s of SLOTS) assert.deepEqual(tap(s, slot(s), game()), { selected: null });
  for (const s of [null, ...SLOTS]) {
    assert.deepEqual(tap(s, { kind: 'table' }, game()), { selected: null });
    assert.deepEqual(tap(s, { kind: 'escape' }, game()), { selected: null });
  }
});

test('a dock tower with no empty doily chosen buys nothing', () => {
  for (const s of [null, 0, 3] as const) {
    const r = tap(s, dock('spoon'), game());
    assert.equal(r.command, undefined);
    assert.equal(r.hint, 'pickEmpty');
    assert.equal(r.selected, s);
  }
});

test('the last pieróg is not for sale: no command, the selection stays', () => {
  const g = newGame(undefined, 1);
  const r = tap(2, dock('carp'), g);
  assert.deepEqual(r, { selected: 2, hint: 'lastPierog' });
});

test('a tower that is still being carried cannot be moved again', () => {
  const g = newGame();
  place(g, 0, 'spoon'); // busy for 0.5 s
  assert.deepEqual(tap(0, slot(1), g), { selected: 0, hint: 'busy' });
});

test('after the run is over nothing is bought and nothing moves', () => {
  const g = game();
  g.status = 'lost';
  assert.equal(tap(1, dock('spoon'), g).command, undefined);
  assert.equal(tap(0, slot(1), g).command, undefined);
});
