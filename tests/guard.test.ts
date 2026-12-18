import test from 'node:test';
import assert from 'node:assert/strict';
import { LANES, SLOT_LANES, SLOTS } from '../src/data.ts';
import type { Lane, Slot } from '../src/data.ts';
import { LANE_CURVES, SLOT_POS } from '../src/layout.ts';
import { paintGuard } from '../src/paint.ts';

/** Runs paintGuard on a fake canvas. Returns the lanes that get a wide visible band, and the ring centres. */
function lit(slot: Slot, pulse: number): { lanes: Lane[]; rings: { x: number; y: number }[] } {
  const lanes: Lane[] = [], rings: { x: number; y: number }[] = [];
  let start = '', curve = '', ring: { x: number; y: number } | null = null;
  const ctx = {
    globalAlpha: 1, lineWidth: 1, strokeStyle: '', lineCap: '',
    save() {}, restore() {}, setLineDash() {},
    beginPath() { curve = ''; ring = null; },
    moveTo(x: number, y: number) { start = `${x},${y}`; },
    quadraticCurveTo(...p: number[]) { curve = `${start},${p.join()}`; },
    arc(x: number, y: number) { ring = { x, y }; },
    stroke() {
      if (ring) rings.push(ring);
      if (!curve || ctx.lineWidth < 48 || ctx.globalAlpha < 0.4) return; // 47 is the thickest sleeve
      const lane = LANES.find((l) => LANE_CURVES[l].map((p) => `${p.x},${p.y}`).join() === curve);
      assert.notEqual(lane, undefined, 'a band outside the lanes');
      lanes.push(lane!);
    },
  };
  paintGuard(ctx as unknown as CanvasRenderingContext2D, slot, pulse);
  return { lanes, rings };
}

for (const slot of SLOTS) {
  test(`highlight: slot ${slot} lights up exactly lanes ${SLOT_LANES[slot].join(' and ')}, and gets a ring`, () => {
    for (const pulse of [0, 0.5, 1]) {
      const { lanes, rings } = lit(slot, pulse);
      assert.deepEqual(lanes, [...SLOT_LANES[slot]]);
      assert.deepEqual(rings, [SLOT_POS[slot]]);
    }
  });
}
