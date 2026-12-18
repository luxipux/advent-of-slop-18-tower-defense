// FROZEN. Draws the shapes on a 2D canvas, in stage units. No animation and no state in here.

import { SLOT_LANES } from './data.ts';
import type { HandType, Lane, Slot, TowerType } from './data.ts';
import { LANE_CURVES, PIEROGI_POS, PLATE, SLOT_POS, STAGE, TABLE, laneAt } from './layout.ts';
import { COLORS, FONT, HAND_ART, INK, PIEROG, PLATE_ART, SLOT_ART, TOWER_ART } from './shapes.ts';
import type { Shape } from './shapes.ts';

type Ctx = CanvasRenderingContext2D;
const cache = new Map<string, Path2D>();
const path = (d: string): Path2D => {
  let p = cache.get(d);
  if (!p) cache.set(d, (p = new Path2D(d)));
  return p;
};

export interface Pose { x: number; y: number; angle?: number; scale?: number; alpha?: number }

/** `flash` (a colour) paints the whole shape in one colour: the hit flash. */
export function paintShape(ctx: Ctx, shape: Shape, pose: Pose, flash?: string): void {
  ctx.save();
  ctx.translate(pose.x, pose.y);
  ctx.rotate(pose.angle ?? 0);
  ctx.scale(pose.scale ?? 1, pose.scale ?? 1);
  ctx.globalAlpha *= pose.alpha ?? 1;
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const l of shape) {
    const p = path(l.d);
    if (l.fill) { ctx.fillStyle = flash ?? l.fill; ctx.fill(p); }
    if (l.stroke) {
      ctx.strokeStyle = flash && l.stroke !== INK ? flash : l.stroke;
      ctx.lineWidth = l.w ?? 1;
      ctx.setLineDash(l.dash as number[] ?? []);
      ctx.stroke(p);
    }
  }
  ctx.restore();
}

/** The part of a lane from `from` to `to` (0..1), as a path on the context. */
function tracePart(ctx: Ctx, lane: Lane, from: number, to: number): void {
  ctx.beginPath();
  const n = 24;
  for (let i = 0; i <= n; i++) {
    const p = laneAt(lane, from + (to - from) * (i / n));
    if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
  }
}

/** A sleeve from the table edge, with its hand. Right hands on the right side: the art is mirrored there. */
export function paintArm(ctx: Ctx, type: HandType, lane: Lane, progress: number, opts: { flash?: string; shake?: number; loot?: number } = {}): void {
  const art = HAND_ART[type];
  const tip = laneAt(lane, Math.max(0.001, progress));
  ctx.save();
  ctx.lineJoin = 'round';
  for (const s of art.sleeve) {
    tracePart(ctx, lane, 0, Math.max(0.001, progress));
    ctx.lineCap = s.cap ?? 'butt';
    ctx.strokeStyle = opts.flash && s.stroke !== INK ? opts.flash : s.stroke;
    ctx.lineWidth = s.w;
    ctx.setLineDash((s.dash as number[]) ?? []);
    ctx.lineDashOffset = s.offset ?? 0;
    ctx.stroke();
  }
  ctx.translate(tip.x, tip.y);
  ctx.rotate(tip.angle + (opts.shake ?? 0));
  if (lane >= 3) ctx.scale(1, -1); // thumbs point to the player on both sides
  if (opts.loot) for (let i = 0; i < opts.loot; i++) paintShape(ctx, PIEROG, { x: 40 + i * 9, y: -4 + i * 12, angle: 0.4 + i });
  paintShape(ctx, art.hand, { x: 0, y: 0 }, opts.flash);
  ctx.restore();
}

/** REQUIRED when a slot is selected: both guarded lanes light up, and the slot gets a ring. `pulse` goes 0..1. */
export function paintGuard(ctx: Ctx, slot: Slot, pulse = 1): void {
  ctx.save();
  ctx.lineCap = 'round';
  for (const lane of SLOT_LANES[slot]) {
    const [a, b, c] = LANE_CURVES[lane];
    const trace = (): void => { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo(b.x, b.y, c.x, c.y); ctx.stroke(); };
    ctx.globalAlpha = 0.45 + 0.2 * pulse;
    ctx.strokeStyle = COLORS.mustard;
    ctx.lineWidth = 62; // wider than the thickest sleeve, so it shows under every arm
    trace();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = COLORS.beet;
    ctx.lineWidth = 3;
    ctx.setLineDash([2, 9]);
    trace();
    ctx.setLineDash([]);
  }
  const s = SLOT_POS[slot];
  ctx.strokeStyle = COLORS.beet;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(s.x, s.y, 36 + 2 * pulse, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

export const paintSlot = (ctx: Ctx, slot: Slot): void => paintShape(ctx, SLOT_ART, SLOT_POS[slot]);
/** The doily under a placed tower: the empty slot without its plus. */
export const paintDoily = (ctx: Ctx, slot: Slot): void => paintShape(ctx, SLOT_ART.slice(0, 3), SLOT_POS[slot]);

/** How much nerve a hand has left (0..1): a small pill over the wrist. Draw it only after the first hit. */
export function paintNerve(ctx: Ctx, lane: Lane, progress: number, left: number): void {
  const p = laneAt(lane, Math.max(0.001, progress));
  const w = 34, x = Math.min(Math.max(p.x - w / 2, 12), STAGE.w - w - 12), y = p.y - 36;
  ctx.save();
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.roundRect(x - 2.5, y - 2.5, w + 5, 11, 5.5);
  ctx.fill();
  ctx.fillStyle = left > 0.35 ? COLORS.mustard : COLORS.beetLight;
  ctx.beginPath();
  ctx.roundRect(x, y, Math.max(5, w * left), 6, 3);
  ctx.fill();
  ctx.restore();
}

export const paintTower = (ctx: Ctx, type: TowerType, pose: Pose, flash?: string): void => paintShape(ctx, TOWER_ART[type], pose, flash);

export function paintPlate(ctx: Ctx, pierogi: number): void {
  paintShape(ctx, PLATE_ART, PLATE);
  for (let i = 0; i < Math.min(pierogi, PIEROGI_POS.length); i++) paintShape(ctx, PIEROG, PIEROGI_POS[i]!);
}

/** The table cloth: linen with a cross-stitch border and the title, embroidered under the plate. */
export function paintTable(ctx: Ctx): void {
  const { x, y, w, h, r } = TABLE;
  ctx.save();
  ctx.fillStyle = COLORS.linen;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
  ctx.stroke();
  ctx.clip();
  ctx.lineCap = 'round';
  const cross = (cx: number, cy: number, s: number, color: string): void => {
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - s, cy - s); ctx.lineTo(cx + s, cy + s); ctx.moveTo(cx + s, cy - s); ctx.lineTo(cx - s, cy + s);
    ctx.stroke();
  };
  const nx = 32, ny = 43;
  for (let i = 0; i <= nx; i++) for (const cy of [y + 15, y + h - 15]) {
    const cx = x + 18 + (i / nx) * (w - 36);
    cross(cx, cy + (i % 4 === 2 ? 5 : i % 2 ? 2.5 : 0) * (cy < y + 50 ? 1 : -1), 2.4, i % 4 === 2 ? COLORS.pineLight : COLORS.beetLight);
  }
  for (let i = 1; i < ny; i++) for (const cx of [x + 15, x + w - 15]) cross(cx, y + 18 + (i / ny) * (h - 36), 2.4, i % 4 === 0 ? COLORS.pineLight : COLORS.beetLight);
  ctx.fillStyle = COLORS.beet;
  ctx.textAlign = 'center';
  ctx.font = `italic 700 22px ${FONT}`;
  ctx.fillText('Not Before', STAGE.w / 2, 478);
  ctx.fillText('the First Star', STAGE.w / 2, 502);
  ctx.restore();
}
