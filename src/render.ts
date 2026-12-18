// One frame on the canvas, and every effect. It reads the game state and never changes it.

import { FLEE_SECONDS, HANDS, LOOT_SECONDS, MOVE_SECONDS, RUN_SECONDS, SLOT_LANES, SLOTS } from './data.ts';
import type { Slot } from './data.ts';
import { PLATE, SLOT_POS, STAGE, WINDOW, laneAt } from './layout.ts';
import { paintArm, paintDoily, paintGuard, paintNerve, paintPlate, paintShape, paintSlot, paintTower } from './paint.ts';
import { COLORS, FONT, HAND_ART, INK, PIEROG, STAR } from './shapes.ts';
import { seconds, ticks } from './sim.ts';
import type { Game, GameEvent } from './sim.ts';

type Ctx = CanvasRenderingContext2D;
type Phase = 'start' | 'play' | 'won' | 'lost';

interface Particle {
  kind: 'dot' | 'line' | 'text' | 'pierog';
  x: number; y: number; vx: number; vy: number;
  life: number; max: number; color: string; size: number;
  text?: string; angle?: number; tx?: number; ty?: number;
}

export interface View {
  phase: Phase;
  selected: Slot | null;
  /** The standing hint on the pill at the bottom of the table. Empty: no pill. */
  hint: string;
}

const clamp = (v: number, lo = 0, hi = 1): number => Math.min(hi, Math.max(lo, v));
const rand = (a: number, b: number): number => a + Math.random() * (b - a);
const hex = (c: string): number[] => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const mix = (a: string, b: string, k: number): string => {
  const x = hex(a), y = hex(b);
  return `rgb(${x.map((v, i) => Math.round(v + (y[i]! - v) * k)).join(',')})`;
};
const WAVE_TOASTS: readonly [number, string][] = [[15, 'The kids are fast'], [30, 'Here come the heavyweights'], [45, 'Everybody at once!']];

export class Renderer {
  private prev = new Map<number, number>(); // hand id -> progress one tick ago
  private flash = new Map<number, number>(); // hand id -> ms of white left
  private drop = new Map<number, number>(); // hand id -> ms since a cat fell on it
  private swing = new Map<number, { t: number; dir: number }>(); // spoon id
  private jump = new Map<number, { t: number; x: number; y: number }>(); // carp id -> target
  private land = new Map<number, number>(); // tower id -> ms since placed
  private from = new Map<number, Slot>(); // tower id -> the slot it was carried from
  private zAcc = new Map<number, number>();
  private steamAcc = 0;
  private particles: Particle[] = [];
  private crumbs: { x: number; y: number }[] = [];
  private t = 0; // ms, the clock of the effects
  private plateJump = 0;
  private plateShake = 0;
  private bump = 0;
  private bounce = 0;
  private shakeMs = 0;
  private shakeAmp = 0;
  private toast: { text: string; ms: number } | null = null;
  private shown = new Set<number>();
  private winT = -1;
  private loseT = -1;
  private scale = 1;

  constructor(private canvas: HTMLCanvasElement, public reduced: boolean) {}

  /** Call when the canvas size on the page changes. */
  resize(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(this.canvas.clientWidth * dpr));
    const h = Math.max(1, Math.round(this.canvas.clientHeight * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    this.scale = w / STAGE.w;
  }

  reset(): void {
    for (const m of [this.prev, this.flash, this.drop, this.swing, this.jump, this.land, this.from, this.zAcc] as Map<number, unknown>[]) m.clear();
    this.particles = [];
    this.crumbs = [];
    this.t = this.plateJump = this.plateShake = this.bump = this.bounce = this.shakeMs = 0;
    this.toast = null;
    this.shown.clear();
    this.winT = this.loseT = -1;
  }

  say(text: string, ms = 1600): void { this.toast = { text, ms }; }
  /** Every empty doily bounces once: a tower needs an empty doily first. */
  bounceSlots(): void { if (!this.reduced) this.bounce = 380; }
  shakePlate(): void { if (!this.reduced) this.plateShake = 320; }

  /** Call before every step(), so that hands can be drawn between two ticks. */
  beforeStep(g: Game): void { for (const h of g.hands) this.prev.set(h.id, h.progress); }

  onPlace(g: Game, slot: Slot, id: number): void {
    this.land.set(id, 0);
    if (!this.reduced) {
      const s = SLOT_POS[slot];
      this.particles.push({ kind: 'pierog', x: PLATE.x, y: PLATE.y, vx: 0, vy: 0, life: 420, max: 420, color: '', size: 1, tx: s.x, ty: s.y });
    }
    void g;
  }

  onMove(id: number, from: Slot, to: Slot): void {
    this.from.set(id, from);
    if (!this.reduced) {
      const s = SLOT_POS[to];
      this.particles.push({ kind: 'text', x: s.x, y: s.y - 34, vx: 0, vy: -28, life: 1000, max: 1000, color: COLORS.beet, size: 16, text: 'free' });
    }
  }

  private tip(lane: Parameters<typeof laneAt>[0], p: number): { x: number; y: number } {
    const w = laneAt(lane, Math.max(0.001, p));
    return { x: w.x + Math.cos(w.angle) * 26, y: w.y + Math.sin(w.angle) * 26 };
  }

  private burst(x: number, y: number, n: number, kind: Particle['kind'], color: string | string[], speed: number, life: number, size: number): void {
    if (this.reduced) return;
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2), v = rand(speed * 0.5, speed);
      const col = Array.isArray(color) ? color[i % color.length]! : color;
      this.particles.push({ kind, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life, max: life, color: col, size, angle: a });
    }
  }

  onEvents(g: Game, events: GameEvent[]): void {
    for (const e of events) {
      if (e.kind === 'hit') {
        const tip = this.tip(e.hand.lane, e.hand.progress);
        this.flash.set(e.hand.id, this.reduced ? 120 : 60);
        if (e.tower.type === 'spoon') {
          const from = SLOT_POS[e.tower.slot];
          this.swing.set(e.tower.id, { t: 0, dir: tip.x >= from.x ? 1 : -1 });
          this.burst(tip.x, tip.y, 3, 'line', COLORS.woodDark, 70, 260, 9);
        } else if (e.tower.type === 'carp') {
          this.jump.set(e.tower.id, { t: 0, x: tip.x, y: tip.y });
          this.burst(tip.x, tip.y, 6, 'dot', COLORS.sky, 110, 520, 3.2);
          this.shakeMs = 160; this.shakeAmp = 4;
        }
      } else if (e.kind === 'hold') {
        this.drop.set(e.hand.id, 0);
      } else if (e.kind === 'beaten') {
        const tip = this.tip(e.hand.lane, e.hand.progress);
        const cols = HAND_ART[e.hand.type].sleeve.map((s) => s.stroke).filter((c) => c !== INK);
        this.burst(tip.x, tip.y, 5, 'line', cols, 130, 520, 12);
      } else if (e.kind === 'stolen') {
        this.plateJump = this.reduced ? 0 : 260;
        this.bump = this.reduced ? 0 : 320;
        for (let i = 0; i < 2; i++) {
          const a = rand(0, Math.PI * 2), r = rand(78, 96);
          this.crumbs.push({ x: PLATE.x + Math.cos(a) * r, y: PLATE.y + Math.sin(a) * r });
        }
      } else if (e.kind === 'won') this.winT = 0;
      else if (e.kind === 'lost') this.loseT = 0;
    }
    void g;
  }

  get winMs(): number { return this.winT; }
  get loseMs(): number { return this.loseT; }

  // --- one frame ---------------------------------------------------------------------------------------------------

  draw(g: Game, alpha: number, dtMs: number, view: View): void {
    const dt = Math.min(dtMs, 50);
    this.t += dt;
    if (this.winT >= 0) this.winT += dt;
    if (this.loseT >= 0) this.loseT += dt;
    if (this.plateJump > 0) this.plateJump -= dt;
    if (this.plateShake > 0) this.plateShake -= dt;
    if (this.bump > 0) this.bump -= dt;
    if (this.bounce > 0) this.bounce -= dt;
    if (this.shakeMs > 0) this.shakeMs -= dt;
    if (this.toast && (this.toast.ms -= dt) <= 0) this.toast = null;
    const sec = seconds(g);
    if (view.phase === 'play') for (const [at, text] of WAVE_TOASTS) if (sec >= at && !this.shown.has(at)) { this.shown.add(at); this.say(text); }
    this.tick(g, dt);

    const ctx = this.canvas.getContext('2d')!;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    if (this.shakeMs > 0 && !this.reduced) ctx.translate(rand(-1, 1) * this.shakeAmp, rand(-1, 1) * this.shakeAmp);

    this.table(ctx, g, alpha, view);
    this.vignette(ctx, g);
    this.window(ctx, g, view);
    this.pill(ctx, view);
    if (this.winT >= 0 && !this.reduced) this.warmth(ctx);
  }

  /** Timers and particles that do not depend on the picture. */
  private tick(g: Game, dt: number): void {
    for (const m of [this.drop, this.land]) for (const [k, v] of m) m.set(k, v + dt);
    for (const [k, v] of this.swing) { if (v.t > 180) this.swing.delete(k); else v.t += dt; }
    for (const [k, v] of this.jump) { if (v.t > 350) this.jump.delete(k); else v.t += dt; }
    for (const [k, v] of this.flash) { if (v <= dt) this.flash.delete(k); else this.flash.set(k, v - dt); }
    if (!this.reduced) {
      for (const h of g.hands) {
        if (h.held > 0 && (h.phase === 'reach' || h.phase === 'grab')) {
          const acc = (this.zAcc.get(h.id) ?? 500) + dt;
          if (acc > 600) {
            const w = laneAt(h.lane, h.progress);
            this.particles.push({ kind: 'text', x: w.x + 8, y: w.y - 16, vx: 6, vy: -14, life: 1400, max: 1400, color: INK, size: 14, text: 'z' });
            this.zAcc.set(h.id, 0);
          } else this.zAcc.set(h.id, acc);
        }
      }
      if (g.status === 'playing' && (this.steamAcc += dt) > 200) {
        this.steamAcc = 0;
        for (const t of g.towers) if (t.type === 'soup' && t.busy === 0) {
          const lane = SLOT_LANES[t.slot][Math.random() < 0.5 ? 0 : 1];
          const w = laneAt(lane, rand(0.1, 0.95));
          this.particles.push({ kind: 'dot', x: w.x + rand(-8, 8), y: w.y, vx: rand(-6, 6), vy: -16, life: 1000, max: 1000, color: COLORS.white, size: rand(3, 5.5) });
        }
      }
    }
    for (const p of this.particles) { p.life -= dt; p.x += p.vx * dt / 1000; p.y += p.vy * dt / 1000; }
    this.particles = this.particles.filter((p) => p.life > 0);
    // Towers that have landed are no longer carried.
    for (const [id] of this.from) if (!g.towers.some((t) => t.id === id && t.busy > 0)) { this.from.delete(id); this.land.set(id, 0); }
  }

  private table(ctx: Ctx, g: Game, alpha: number, view: View): void {
    // The cloth, as in paint.ts, under everything else.
    paintTableLayer(ctx);
    const pulse = (Math.sin(this.t / 250) + 1) / 2;
    const selTower = view.selected !== null && g.towers.some((t) => t.slot === view.selected);
    if (view.selected !== null && view.phase !== 'won' && view.phase !== 'lost') paintGuard(ctx, view.selected, pulse);
    for (const t of g.towers) if (this.from.has(t.id)) paintGuard(ctx, t.slot, 1); // the new place, for the whole carry
    for (const s of SLOTS) {
      const has = g.towers.some((t) => t.slot === s);
      if (has) paintDoily(ctx, s);
      else if (this.bounce > 0) {
        const p = SLOT_POS[s], k = Math.sin(Math.PI * (1 - this.bounce / 380));
        ctx.save(); ctx.translate(p.x, p.y - 8 * k); ctx.translate(-p.x, -p.y); paintSlot(ctx, s); ctx.restore();
      } else paintSlot(ctx, s);
      if (selTower && !has) { // an empty doily breathes: the tower can go here
        const p = SLOT_POS[s];
        ctx.save();
        ctx.globalAlpha = 0.35 + 0.5 * pulse;
        ctx.strokeStyle = COLORS.mustard;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 34 + 2 * pulse, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }
    // Plate.
    ctx.save();
    const jump = this.plateJump > 0 ? -7 * Math.sin(Math.PI * (1 - this.plateJump / 260)) : 0;
    const shake = this.plateShake > 0 ? Math.sin(this.t / 22) * 4 * (this.plateShake / 320) : 0;
    ctx.translate(PLATE.x + shake, PLATE.y + jump);
    if (this.loseT >= 0) ctx.rotate(this.reduced ? 0 : 3 * Math.PI * (1 - Math.pow(1 - clamp(this.loseT / 800), 3)));
    ctx.translate(-PLATE.x, -PLATE.y);
    paintPlate(ctx, g.pierogi);
    ctx.restore();
    for (const c of this.crumbs) {
      ctx.fillStyle = COLORS.dough; ctx.strokeStyle = INK; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(c.x, c.y, 2.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    this.arms(ctx, g, alpha);
    this.towers(ctx, g, alpha);
    for (const h of g.hands) { // the cats on wrists and the nerve bars come last, over the hands
      if (h.held > 0 && (h.phase === 'reach' || h.phase === 'grab')) {
        const w = laneAt(h.lane, h.progress);
        const k = clamp((this.drop.get(h.id) ?? 999) / 300);
        const sx = this.reduced ? 1 : 1.25 - 0.25 * k, sy = this.reduced ? 1 : 0.75 + 0.25 * k;
        ctx.save();
        ctx.translate(w.x, w.y);
        ctx.scale(sx * 0.95, sy * 0.95);
        paintTower(ctx, 'cat', { x: 0, y: 0 });
        ctx.restore();
      }
    }
    this.particleLayer(ctx);
  }

  private arms(ctx: Ctx, g: Game, alpha: number): void {
    const out = this.winT >= 0 && !this.reduced ? easeInOut(clamp((this.winT - 250) / 1200)) : 0;
    for (const h of g.hands) {
      const def = HANDS[h.type];
      const before = this.prev.get(h.id) ?? h.progress;
      let p: number;
      if (h.phase === 'reach' || h.phase === 'grab') p = before + (h.progress - before) * alpha;
      else p = h.progress * clamp((h.timer + 1 - alpha) / ticks(h.phase === 'flee' ? FLEE_SECONDS : LOOT_SECONDS));
      p *= 1 - out;
      const low = h.nerve / def.nerve < 0.35;
      let shake = 0;
      if (!this.reduced) {
        if (h.phase === 'grab') shake = Math.sin(this.t / 25) * 0.12;
        else if (h.phase === 'flee') shake = Math.sin(this.t / 20) * 0.22;
        else if (h.held > 0) shake = Math.sin(this.t / 30) * 0.05;
        else if (low) shake = Math.sin(this.t / 35) * 0.035;
      }
      const flash = this.flash.has(h.id) ? (this.reduced ? COLORS.mustard : '#ffffff') : undefined;
      paintArm(ctx, h.type, h.lane, p, { flash, shake, loot: h.phase === 'loot' ? h.loot : 0 });
      const slowed = h.phase === 'reach' && !def.soupProof && g.towers.some((t) => t.type === 'soup' && t.busy === 0 && SLOT_LANES[t.slot].includes(h.lane));
      if (slowed) { // a warm beet tint on the cuff
        const w = laneAt(h.lane, Math.max(0.001, p));
        const half = HAND_ART[h.type].width / 2;
        ctx.save();
        ctx.translate(w.x, w.y);
        ctx.rotate(w.angle);
        ctx.strokeStyle = COLORS.beetLight;
        ctx.globalAlpha = 0.85;
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(-9, -half + 3); ctx.lineTo(-9, half - 3); ctx.stroke();
        ctx.restore();
      }
      if (h.nerve < def.nerve && (h.phase === 'reach' || h.phase === 'grab')) paintNerve(ctx, h.lane, p, h.nerve / def.nerve);
    }
  }

  private towers(ctx: Ctx, g: Game, alpha: number): void {
    for (const t of g.towers) {
      const to = SLOT_POS[t.slot];
      let x = to.x, y = to.y, sx = 1, sy = 1, angle = 0, a = 1, shadow = false;
      const from = this.from.get(t.id);
      if (from !== undefined) { // carried: it flies in an arc, a little larger, with a shadow on the table
        const k = 1 - clamp((t.busy + 1 - alpha) / ticks(MOVE_SECONDS));
        const f = SLOT_POS[from];
        x = f.x + (to.x - f.x) * k;
        y = f.y + (to.y - f.y) * k;
        ctx.save();
        ctx.fillStyle = 'rgba(58,34,48,0.28)';
        ctx.beginPath(); ctx.ellipse(x + 4, y + 14, 24, 9, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        y -= Math.sin(Math.PI * k) * 34;
        sx = sy = 1.15;
        shadow = true;
      }
      const landed = this.land.get(t.id);
      if (!shadow && landed !== undefined && landed < 250 && !this.reduced) {
        const k = clamp(landed / 250);
        sx = 1 + 0.2 * (1 - k); sy = 1 - 0.2 * (1 - k);
      }
      const sw = this.swing.get(t.id);
      if (sw && !this.reduced) angle = sw.dir * 0.87 * Math.sin(Math.PI * clamp(sw.t / 180));
      const jp = this.jump.get(t.id);
      if (jp && !this.reduced) {
        const k = Math.sin(Math.PI * clamp(jp.t / 350));
        x += (jp.x - to.x) * 0.85 * k; y += (jp.y - to.y) * 0.85 * k;
        sx = sy = 1 + 0.12 * k;
      }
      if (t.type === 'cat' && t.busy === 0 && g.hands.some((h) => h.held > 0 && SLOT_LANES[t.slot].includes(h.lane) && (h.phase === 'reach' || h.phase === 'grab'))) a = 0.3;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.scale(sx, sy);
      ctx.globalAlpha = a;
      paintTower(ctx, t.type, { x: 0, y: 0 });
      ctx.restore();
    }
  }

  private particleLayer(ctx: Ctx): void {
    for (const p of this.particles) {
      const k = clamp(p.life / p.max);
      ctx.save();
      ctx.globalAlpha = p.kind === 'pierog' ? 1 : Math.min(1, k * 1.6);
      if (p.kind === 'dot') {
        ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
      } else if (p.kind === 'line') {
        ctx.strokeStyle = p.color; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + Math.cos(p.angle ?? 0) * p.size, p.y + Math.sin(p.angle ?? 0) * p.size); ctx.stroke();
      } else if (p.kind === 'text') {
        ctx.fillStyle = p.color; ctx.font = `italic 700 ${p.size}px ${FONT}`; ctx.textAlign = 'center';
        ctx.fillText(p.text ?? '', p.x, p.y);
      } else {
        const u = 1 - k; // a pieróg flying from the plate to a new tower
        const x = PLATE.x + ((p.tx ?? 0) - PLATE.x) * u, y = PLATE.y + ((p.ty ?? 0) - PLATE.y) * u - Math.sin(Math.PI * u) * 40;
        paintShape(ctx, PIEROG, { x, y, scale: 0.9, angle: u * 6 });
      }
      ctx.restore();
    }
  }

  /** The last 10 s: the room gets darker around the table. */
  private vignette(ctx: Ctx, g: Game): void {
    const sec = seconds(g);
    if (sec < RUN_SECONDS - 10 || g.status === 'won') return;
    const k = clamp((sec - (RUN_SECONDS - 10)) / 10);
    const grad = ctx.createRadialGradient(PLATE.x, PLATE.y, 160, PLATE.x, PLATE.y, 470);
    grad.addColorStop(0, 'rgba(14,23,48,0)');
    grad.addColorStop(1, `rgba(14,23,48,${0.55 * k})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, STAGE.w, STAGE.h);
  }

  /** The night window with the clock, the pierogi count and the place of the star. */
  private window(ctx: Ctx, g: Game, view: View): void {
    const { x, y, w, h } = WINDOW;
    const sec = seconds(g);
    const won = g.status === 'won';
    ctx.save();
    const sky = ctx.createLinearGradient(0, y, 0, y + h);
    sky.addColorStop(0, COLORS.nightDeep);
    sky.addColorStop(1, mix('#5a4a78', COLORS.night, clamp(sec / RUN_SECONDS)));
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.fillStyle = sky; ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.stroke();
    ctx.clip();
    const last = !won && sec >= RUN_SECONDS - 10 && g.status === 'playing';
    if (last) { // a faint glow, not the star, grows in the window
      const k = clamp((sec - (RUN_SECONDS - 10)) / 10);
      const glow = ctx.createRadialGradient(330, 50, 0, 330, 50, 55);
      glow.addColorStop(0, `rgba(255,233,168,${0.45 * k})`);
      glow.addColorStop(1, 'rgba(255,233,168,0)');
      ctx.fillStyle = glow; ctx.fillRect(x, y, w, h);
    }
    if (won && this.winT >= 250) { // the star: it appears with a long sparkle
      const k = clamp((this.winT - 250) / 700);
      const s = this.reduced ? 1.6 : 1.6 * (1 + 0.25 * Math.sin(Math.PI * k)) * clamp(k * 2.2);
      const rays = clamp((this.winT - 250) / 1800);
      if (!this.reduced) {
        ctx.save(); ctx.translate(330, 50); ctx.rotate(rays * 1.2);
        ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = 2.5; ctx.lineCap = 'round'; ctx.globalAlpha = 1 - rays;
        for (let i = 0; i < 8; i++) { ctx.rotate(Math.PI / 4); ctx.beginPath(); ctx.moveTo(24, 0); ctx.lineTo(24 + 36 * Math.sin(Math.PI * rays / 1.2 + 0.2), 0); ctx.stroke(); }
        ctx.restore();
      }
      paintShape(ctx, STAR, { x: 330, y: 50, scale: s });
    }
    ctx.restore();
    // The clock.
    const left = won ? 0 : Math.ceil((ticks(RUN_SECONDS) - g.tick) / 50);
    const beat = last && !this.reduced ? Math.max(0, 1 - ((g.tick % 50) / 50) * 4) : 0;
    const size = (last ? 56 : 46) * (1 + 0.1 * beat);
    ctx.textAlign = 'center';
    ctx.fillStyle = last ? '#ff8fa3' : COLORS.white;
    ctx.font = `700 ${size}px ${FONT}`;
    ctx.fillText(`${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`, 200, last ? 70 : 66);
    ctx.fillStyle = '#c9d3e6';
    ctx.font = `600 12px ${FONT}`;
    ctx.fillText('until the first star', 200, 92);
    // The pierogi count, with a bump when one is stolen.
    paintShape(ctx, PIEROG, { x: 58, y: 48, scale: 1.1 });
    ctx.textAlign = 'left';
    ctx.fillStyle = this.bump > 0 ? '#ff8fa3' : COLORS.white;
    ctx.font = `700 ${26 * (1 + 0.3 * clamp(this.bump / 320))}px ${FONT}`;
    ctx.fillText(String(g.pierogi), 76, 57);
    void view;
  }

  private pill(ctx: Ctx, view: View): void {
    const text = this.toast?.text ?? (view.phase === 'won' || view.phase === 'lost' ? '' : view.hint);
    if (!text) return;
    ctx.save();
    let size = 13;
    ctx.font = `700 ${size}px ${FONT}`;
    const maxText = 214;
    while (ctx.measureText(text).width > maxText && size > 9) ctx.font = `700 ${--size}px ${FONT}`;
    const w = Math.min(250, ctx.measureText(text).width + 30);
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.roundRect(STAGE.w / 2 - w / 2, 590, w, 30, 15); ctx.fill();
    ctx.fillStyle = COLORS.white;
    ctx.textAlign = 'center';
    ctx.fillText(text, STAGE.w / 2, 609);
    ctx.restore();
  }

  /** Candle-warm light over the table after the star. */
  private warmth(ctx: Ctx): void {
    const k = clamp((this.winT - 250) / 1200);
    const grad = ctx.createRadialGradient(PLATE.x, PLATE.y, 20, PLATE.x, PLATE.y, 360);
    grad.addColorStop(0, `rgba(255,196,110,${0.3 * k})`);
    grad.addColorStop(1, `rgba(255,170,80,${0.06 * k})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 112, STAGE.w, 528);
  }
}

const easeInOut = (k: number): number => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);

import { paintTable } from './paint.ts';
function paintTableLayer(ctx: Ctx): void { paintTable(ctx); }
