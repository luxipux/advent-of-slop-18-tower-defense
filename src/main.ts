import './style.css';
import { GRADES, RUN_SECONDS, SLOTS } from './data.ts';
import type { HandType, Slot, TowerType } from './data.ts';
import { tap } from './input.ts';
import type { Tap } from './input.ts';
import { Renderer } from './render.ts';
import { Sfx } from './audio.ts';
import { share } from './card.ts';
import type { RunResult } from './card.ts';
import { FixedClock, newGame, place, move, seconds, step, towerAt } from './sim.ts';
import type { Game, GameEvent } from './sim.ts';
import { DOCK, Ui } from './ui.ts';

type Phase = 'start' | 'play' | 'won' | 'lost';

const reducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
const sfx = new Sfx();
const clock = new FixedClock();
let game: Game = newGame();
let phase: Phase = 'start';
let selected: Slot | null = null;
let hint = '';
let lastHand: HandType | null = null;
let cardShown = false;
let frozen = false; // the debug pose stops the game

const ui = new Ui(document.getElementById('app')!, {
  tap: (what) => handle(what),
  sound: () => { sfx.wake(); sfx.setOn(!sfx.on); ui.setSound(sfx.on); },
  again: () => restart(),
  share: () => void doShare(),
});
const renderer = new Renderer(ui.canvas, reducedQuery.matches);
reducedQuery.addEventListener('change', () => { renderer.reduced = reducedQuery.matches; });

const label = (s: Slot): string => towerAt(game, s)?.type ?? 'empty';

function syncUi(): void {
  const t = selected === null ? undefined : towerAt(game, selected);
  ui.setSelection(selected, t !== undefined, selected !== null && t === undefined);
  ui.setSlots(SLOTS.map(label), selected);
  if (phase === 'start' && selected === null) hint = 'Tap a doily to place your first tower';
  else if (selected === null) hint = '';
  else hint = t ? 'Tap an empty doily to move it. Free!' : 'Pick a tower below';
}

function handle(what: Tap): void {
  sfx.wake();
  if (frozen || phase === 'won' || phase === 'lost') return;
  const out = tap(selected, what, game);
  selected = out.selected;
  if (out.hint === 'pickEmpty') { renderer.say('Pick an empty doily first'); renderer.bounceSlots(); }
  else if (out.hint === 'lastPierog') { renderer.say('The last pieróg is not for sale'); renderer.shakePlate(); }
  else if (out.hint === 'busy') renderer.say('Wait, it is still on the way');
  const c = out.command;
  if (c?.do === 'place') {
    if (place(game, c.slot, c.type)) {
      if (phase === 'start') phase = 'play'; // the clock starts with the first tower
      renderer.onPlace(game, c.slot, towerAt(game, c.slot)!.id);
      sfx.place();
      ui.announce(`${c.type} placed on doily ${c.slot + 1}`);
    }
  } else if (c?.do === 'move') {
    const tower = towerAt(game, c.from);
    if (tower && move(game, c.from, c.to)) {
      renderer.onMove(tower.id, c.from, c.to);
      sfx.swish();
      ui.announce(`${tower.type} moved to doily ${c.to + 1}, free`);
    }
  }
  syncUi();
}

function onEvents(events: GameEvent[]): void {
  renderer.onEvents(game, events);
  for (const e of events) {
    if (e.kind === 'hit') (e.tower.type === 'carp' ? sfx.slap() : sfx.knock());
    else if (e.kind === 'hold') sfx.hold();
    else if (e.kind === 'beaten') sfx.whoosh();
    else if (e.kind === 'stolen') { sfx.stolen(); lastHand = e.hand.type; }
    else if (e.kind === 'won') { sfx.bell(); phase = 'won'; selected = null; syncUi(); }
    else if (e.kind === 'lost') { sfx.lost(); lastHand = e.hand.type; phase = 'lost'; selected = null; syncUi(); }
  }
}

function runResult(): RunResult {
  const won = game.status === 'won';
  return {
    won,
    seconds: won ? RUN_SECONDS : seconds(game),
    pierogi: game.pierogi,
    towers: game.towers.map((t): { slot: Slot; type: TowerType } => ({ slot: t.slot, type: t.type })),
    grade: GRADES.find((g) => game.pierogi >= g.min)?.title ?? '',
  };
}

async function doShare(): Promise<void> {
  try {
    const r = await share(runResult());
    ui.note(r === 'shared' ? 'Shared.' : r === 'saved' ? 'Picture saved, and the text is copied.' : '');
  } catch {
    ui.note('Sharing did not work here.');
  }
}

function restart(): void {
  game = newGame();
  phase = 'start';
  selected = null;
  lastHand = null;
  cardShown = false;
  frozen = false;
  clock.reset();
  renderer.reset();
  ui.hideCard();
  syncUi();
  ui.announce('New game');
}

function beat(prevTick: number): void {
  // A quiet clock tick once a second in the last 10 s, twice a second in the last 5 s.
  const t = game.tick;
  if (t < (RUN_SECONDS - 10) * 50 || t === prevTick) return;
  if (t % 50 === 0 || (t >= (RUN_SECONDS - 5) * 50 && t % 50 === 25)) sfx.tick();
}

let last = performance.now();
function frame(now: number): void {
  requestAnimationFrame(frame);
  const dt = now - last;
  last = now;
  if (phase === 'play' && !frozen) {
    const n = clock.ticksFor(dt);
    for (let i = 0; i < n && game.status === 'playing'; i++) {
      renderer.beforeStep(game);
      const before = game.tick;
      const events = step(game);
      beat(before);
      onEvents(events);
    }
  }
  const alpha = phase === 'play' && !frozen && game.status === 'playing' ? clock.alpha : 1;
  renderer.draw(game, alpha, dt, { phase, selected, hint });
  const left = phase === 'won' ? 0 : Math.ceil((RUN_SECONDS * 50 - game.tick) / 50);
  document.body.dataset.clock = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  document.body.dataset.phase = phase;
  document.body.dataset.pierogi = String(game.pierogi);
  if (!cardShown && ((phase === 'won' && renderer.winMs >= 1200) || (phase === 'lost' && renderer.loseMs >= 800))) {
    cardShown = true;
    ui.showCard({ won: phase === 'won', seconds: seconds(game), pierogi: game.pierogi, grade: runResult().grade, lastHand });
  }
}

function resize(): void { renderer.resize(); }
new ResizeObserver(resize).observe(ui.canvas);
window.addEventListener('resize', resize);
resize();

window.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (ui.cardOpen) {
    if ((e.key === 'r' || e.key === 'R') && ui.cardReady) { e.preventDefault(); restart(); }
    return;
  }
  if (e.key === 'Escape') handle({ kind: 'escape' });
  else if (e.key >= '1' && e.key <= '4') { e.preventDefault(); handle({ kind: 'dock', type: DOCK[Number(e.key) - 1]!.type }); }
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) sfx.suspend(); else { sfx.resume(); clock.reset(); last = performance.now(); }
});

// A tap that starts anywhere on the page should not scroll or zoom it.
document.addEventListener('gesturestart', (e) => e.preventDefault());

if (import.meta.env.DEV) {
  const pose = new URLSearchParams(location.search).get('pose');
  if (pose === 'finale' || pose === 'won') {
    void import('./bots.ts').then(({ careful }) => {
      const bot = careful(1.5);
      game = newGame();
      const stop = pose === 'finale' ? 57 * 50 : Infinity;
      while (game.status === 'playing' && game.tick < stop) { bot(game); step(game); }
      if (pose === 'won') { phase = 'won'; renderer.onEvents(game, [{ kind: 'won' }]); } else { phase = 'play'; frozen = true; }
      syncUi();
    });
  }
}

syncUi();
requestAnimationFrame(frame);
