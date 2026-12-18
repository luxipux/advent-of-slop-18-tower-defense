// The picture and the words for "Share": 1200 x 630, drawn on a canvas.

import type { Slot, TowerType } from './data.ts';
import { PLATE, SLOT_POS } from './layout.ts';
import { paintDoily, paintPlate, paintShape, paintSlot, paintTower } from './paint.ts';
import { COLORS, FONT, INK, STAR } from './shapes.ts';

export interface RunResult {
  won: boolean;
  /** Seconds survived: 60 on a win. */
  seconds: number;
  pierogi: number;
  towers: { slot: Slot; type: TowerType }[];
  grade: string;
}

export const shareText = (r: RunResult): string => r.won
  ? `I kept ${r.pierogi} of 12 pierogi safe until the first star.`
  : `Babcia's plate was empty after ${r.seconds.toFixed(1)} s. The star was not out yet.`;

export function drawCard(r: RunResult): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 1200;
  c.height = 630;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = COLORS.room;
  ctx.fillRect(0, 0, 1200, 630);
  ctx.fillStyle = COLORS.linen;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.roundRect(18, 18, 1164, 594, 36);
  ctx.fill();
  ctx.stroke();
  // Cross-stitch border.
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineWidth = 3;
  const cross = (x: number, y: number, col: string): void => {
    ctx.strokeStyle = col;
    ctx.beginPath();
    ctx.moveTo(x - 4, y - 4); ctx.lineTo(x + 4, y + 4); ctx.moveTo(x + 4, y - 4); ctx.lineTo(x - 4, y + 4);
    ctx.stroke();
  };
  for (let i = 0; i <= 50; i++) for (const y of [44, 586]) cross(44 + i * 22.24, y, i % 4 === 2 ? COLORS.pineLight : COLORS.beetLight);
  for (let i = 1; i < 25; i++) for (const x of [44, 1156]) cross(x, 44 + i * 22.6, i % 4 === 0 ? COLORS.pineLight : COLORS.beetLight);
  ctx.restore();

  // Words.
  ctx.textAlign = 'left';
  ctx.fillStyle = COLORS.beet;
  ctx.font = `italic 700 54px ${FONT}`;
  ctx.fillText('Not Before', 84, 134);
  ctx.fillText('the First Star', 84, 196);
  ctx.fillStyle = INK;
  ctx.font = `700 ${r.won ? 76 : 84}px ${FONT}`;
  ctx.fillText(r.won ? '60.0s — SURVIVED!' : `Survived ${r.seconds.toFixed(1)}s`, 84, 340);
  ctx.font = `600 36px ${FONT}`;
  ctx.fillText(r.won ? r.grade : 'The plate is empty. The star is not out.', 84, 400);
  ctx.font = `600 30px ${FONT}`;
  ctx.fillStyle = COLORS.woodDark;
  ctx.fillText(r.won ? `${r.pierogi} of 12 pierogi left for supper` : '0 of 12 pierogi left for supper', 84, 450);
  ctx.font = `600 22px ${FONT}`;
  ctx.fillText(`${location.host}${location.pathname}`, 84, 560);

  // The table: plate, pierogi that are left, towers in their doilies.
  ctx.save();
  ctx.translate(900, 330);
  ctx.scale(1.35, 1.35);
  ctx.translate(-PLATE.x, -PLATE.y);
  for (const s of [0, 1, 2, 3, 4, 5] as const) {
    if (r.towers.some((t) => t.slot === s)) paintDoily(ctx, s); else paintSlot(ctx, s);
  }
  paintPlate(ctx, r.pierogi);
  for (const t of r.towers) paintTower(ctx, t.type, SLOT_POS[t.slot]);
  ctx.restore();
  if (r.won) {
    ctx.fillStyle = COLORS.night;
    ctx.beginPath();
    ctx.arc(1090, 90, 44, 0, Math.PI * 2);
    ctx.fill();
    paintShape(ctx, STAR, { x: 1090, y: 90, scale: 1.4 });
  }
  return c;
}

export type ShareResult = 'shared' | 'saved' | 'cancelled';

/** The picture goes to the share sheet when the browser can do that, otherwise it is downloaded and the text is copied. */
export async function share(r: RunResult): Promise<ShareResult> {
  const blob = await new Promise<Blob | null>((done) => drawCard(r).toBlob(done, 'image/png'));
  const text = `${shareText(r)} ${location.href}`;
  const file = blob ? new File([blob], 'not-before-the-first-star.png', { type: 'image/png' }) : null;
  if (file && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text });
      return 'shared';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelled';
    }
  }
  if (blob) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'not-before-the-first-star.png';
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); }, 2000);
  }
  await navigator.clipboard?.writeText(text).catch(() => {});
  return 'saved';
}
