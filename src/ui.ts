// The page around the canvas: the six slot buttons, the dock, the sound button and the end card. No game rules here.

import { SLOTS, START_PIEROGI, TOWER_COST } from './data.ts';
import type { HandType, Slot, TowerType } from './data.ts';
import { SLOT_POS, STAGE } from './layout.ts';
import { paintShape, paintTower } from './paint.ts';
import { PIEROG } from './shapes.ts';
import type { Tap } from './input.ts';

export const DOCK: readonly { type: TowerType; name: string; hint: string }[] = [
  { type: 'spoon', name: 'Spoon', hint: 'Hits the nearest. Weak on wool.' },
  { type: 'soup', name: 'Soup', hint: 'Slows both. Not the mitt.' },
  { type: 'cat', name: 'Cat', hint: 'Holds the nearest for 4\u00a0s.' },
  { type: 'carp', name: 'Carp', hint: 'Slaps the toughest. Misses kids.' },
];
const HAND_NAMES: Record<HandType, string> = { kid: 'a Kid', uncle: 'Uncle', grandpa: 'Grandpa', auntie: 'Auntie' };

export interface EndInfo {
  won: boolean;
  seconds: number;
  pierogi: number;
  grade: string;
  lastHand: HandType | null;
}

export interface Handlers {
  tap(what: Tap): void;
  sound(): void;
  again(): void;
  share(): void;
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};

const SPEAKER = (on: boolean): string => `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M3 9v6h4l5 4V5L7 9H3z" fill="currentColor"/>${
  on ? '<path d="M15.5 8.5a5 5 0 0 1 0 7M18 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'
    : '<path d="M16 9l5 6M21 9l-5 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'}</svg>`;

export class Ui {
  readonly canvas = el('canvas', 'board');
  private slots: HTMLButtonElement[] = [];
  private dock: HTMLButtonElement[] = [];
  private dockEl = el('div', 'dock');
  private soundBtn = el('button', 'sound');
  private card = el('div', 'card');
  private cardShownAt = 0;
  private cardNote = el('p', 'note');
  private again = el('button', 'again', 'Play again');
  private shareBtn = el('button', 'share', 'Share');
  private cardTitle = el('h2');
  private cardGrade = el('p', 'grade');
  private cardPierogi = el('canvas', 'row');
  private cardLeft = el('p', 'left');
  private cardMore = el('p', 'more');
  private live = el('p', 'sr');
  private stage = el('div', 'stage');

  constructor(root: HTMLElement, private h: Handlers) {
    const pitch = el('aside', 'pitch');
    pitch.append(
      el('h1', '', 'Not Before the First Star'),
      el('p', '', 'Twelve pierogi, six greedy arms, one minute. Every tower costs a pieróg, and a stolen pieróg costs you one too. Moving a tower is free.'),
      el('p', 'custom', 'On Christmas Eve in Poland, supper starts when the first star appears.'),
    );

    this.canvas.setAttribute('role', 'img');
    this.canvas.setAttribute('aria-label', 'Babcia\'s table seen from above: a plate of pierogi in the middle, six doilies around it, a window with the clock above.');
    this.canvas.addEventListener('pointerdown', (e) => { if (e.button === 0) { e.preventDefault(); h.tap({ kind: 'table' }); } });

    for (const s of SLOTS) {
      const b = el('button', 'slot');
      b.type = 'button';
      b.style.left = `${(SLOT_POS[s].x / STAGE.w) * 100}%`;
      b.style.top = `${(SLOT_POS[s].y / STAGE.h) * 100}%`;
      b.setAttribute('aria-label', `Doily ${s + 1}, empty`);
      this.act(b, () => h.tap({ kind: 'slot', slot: s }));
      this.slots.push(b);
    }

    this.soundBtn.type = 'button';
    this.soundBtn.setAttribute('aria-label', 'Sound');
    this.soundBtn.setAttribute('aria-pressed', 'true');
    this.soundBtn.innerHTML = SPEAKER(true);
    this.act(this.soundBtn, () => h.sound());

    this.buildCard();
    this.live.setAttribute('role', 'status');
    this.live.setAttribute('aria-live', 'polite');
    this.stage.append(this.canvas, ...this.slots, this.soundBtn, this.card, this.live);

    DOCK.forEach((d, i) => {
      const b = el('button', 'tower');
      b.type = 'button';
      b.setAttribute('aria-keyshortcuts', String(i + 1));
      const icon = el('canvas', 'icon');
      icon.width = icon.height = 96;
      const ctx = icon.getContext('2d')!;
      ctx.translate(48, 48);
      paintTower(ctx, d.type, { x: 0, y: 0, scale: 1.3 });
      const price = el('span', 'price');
      const pc = el('canvas', 'mini');
      pc.width = pc.height = 40;
      const pctx = pc.getContext('2d')!;
      pctx.translate(20, 20);
      paintShape(pctx, PIEROG, { x: 0, y: 0, scale: 0.7 });
      price.append(pc, document.createTextNode(String(TOWER_COST)));
      b.append(icon, price, el('span', 'name', d.name), el('span', 'tip', d.hint));
      this.act(b, () => h.tap({ kind: 'dock', type: d.type }));
      this.dock.push(b);
    });
    this.dockEl.append(...this.dock);

    const play = el('div', 'play');
    play.append(this.stage, this.dockEl);
    root.append(pitch, play);
    this.setSelection(null, false, false);
  }

  /** Pointer for instant response; click only for the keyboard (detail 0), so a tap is not counted twice. */
  private act(b: HTMLElement, fn: () => void): void {
    b.addEventListener('pointerdown', (e) => { if (e.button === 0) { e.preventDefault(); fn(); } });
    b.addEventListener('click', (e) => { if (e.detail === 0) fn(); });
  }

  private buildCard(): void {
    this.card.hidden = true;
    this.card.setAttribute('role', 'dialog');
    this.card.setAttribute('aria-label', 'Result');
    this.cardPierogi.width = 12 * 40;
    this.cardPierogi.height = 44;
    this.again.type = 'button';
    this.shareBtn.type = 'button';
    for (const b of [this.again, this.shareBtn]) b.addEventListener('pointerdown', (e) => e.stopPropagation());
    const run = (b: HTMLButtonElement, fn: () => void): void => {
      const go = (): void => { if (performance.now() - this.cardShownAt >= 400) fn(); };
      b.addEventListener('pointerdown', (e) => { if (e.button === 0) { e.preventDefault(); go(); } });
      b.addEventListener('click', (e) => { if (e.detail === 0) go(); });
    };
    run(this.again, () => this.h.again());
    run(this.shareBtn, () => this.h.share());
    const buttons = el('div', 'buttons');
    buttons.append(this.again, this.shareBtn);
    const inner = el('div', 'inner');
    inner.append(this.cardTitle, this.cardGrade, this.cardPierogi, this.cardLeft, this.cardMore, buttons, this.cardNote);
    this.card.append(inner);
    // The card lets no taps through to the game.
    this.card.addEventListener('pointerdown', (e) => { e.stopPropagation(); });
  }

  // --- state from the game --------------------------------------------------------------------------------------

  setSlots(labels: readonly string[], selected: Slot | null): void {
    SLOTS.forEach((s) => {
      this.slots[s]!.setAttribute('aria-label', `Doily ${s + 1}, ${labels[s]}${selected === s ? ', selected' : ''}`);
      this.slots[s]!.setAttribute('aria-pressed', String(selected === s));
    });
  }

  /** `armed`: an empty doily is selected, so the dock can buy. */
  setSelection(selected: Slot | null, hasTower: boolean, armed: boolean): void {
    this.dockEl.classList.toggle('armed', armed);
    this.dockEl.classList.toggle('dim', !armed);
    this.stage.dataset.selected = selected === null ? '' : String(selected);
    this.stage.dataset.kind = selected === null ? '' : hasTower ? 'tower' : 'empty';
  }

  setSound(on: boolean): void {
    this.soundBtn.innerHTML = SPEAKER(on);
    this.soundBtn.setAttribute('aria-pressed', String(on));
  }

  announce(text: string): void { this.live.textContent = text; }

  showCard(info: EndInfo): void {
    this.cardShownAt = performance.now();
    this.card.hidden = false;
    this.card.classList.toggle('won', info.won);
    this.cardTitle.textContent = info.won ? '60.0s \u2014 SURVIVED!' : `Survived ${info.seconds.toFixed(1)}s`;
    this.cardGrade.textContent = info.won ? info.grade : 'The plate is empty. The star is not out.';
    this.cardGrade.hidden = info.won && info.grade === '';
    const ctx = this.cardPierogi.getContext('2d')!;
    ctx.clearRect(0, 0, this.cardPierogi.width, this.cardPierogi.height);
    for (let i = 0; i < START_PIEROGI; i++) {
      ctx.save();
      ctx.globalAlpha = i < info.pierogi ? 1 : 0.22;
      paintShape(ctx, PIEROG, { x: 20 + i * 40, y: 22, scale: 0.95 });
      ctx.restore();
    }
    this.cardPierogi.hidden = !info.won;
    this.cardLeft.hidden = !info.won;
    this.cardLeft.textContent = info.pierogi === 1 ? '1 pieróg left for supper' : `${info.pierogi} pierogi left for supper`;
    this.cardMore.hidden = info.won || info.lastHand === null;
    this.cardMore.textContent = info.lastHand === null ? '' : `Last one taken by: ${HAND_NAMES[info.lastHand].replace(/^a /, '')}`;
    this.cardNote.textContent = '';
    this.announce(`${this.cardTitle.textContent}. ${this.cardGrade.textContent ?? ''}`);
    this.again.focus({ preventScroll: true });
  }

  hideCard(): void {
    this.card.hidden = true;
    this.cardNote.textContent = '';
  }

  get cardOpen(): boolean { return !this.card.hidden; }
  get cardReady(): boolean { return this.cardOpen && performance.now() - this.cardShownAt >= 400; }
  note(text: string): void { this.cardNote.textContent = text; }
  focusAgain(): void { this.again.focus({ preventScroll: true }); }
}
