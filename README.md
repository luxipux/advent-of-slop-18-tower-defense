# Not Before the First Star

**Play: https://luxipux.github.io/advent-of-slop-18-tower-defense/**

A tower defense game that lasts one minute. It is Christmas Eve. Babcia's plate holds twelve pierogi, and six greedy
arms (kids, uncles, grandpa, auntie) reach in from the edges of the table. Nobody eats before the first star comes out.
Hold the plate until the clock runs out.

Made for day 18 of [Advent of AI Slop](https://advent-of-slop.quesma.com/day/18/), "Tower defense".

![The last seconds, with Auntie at the plate](public/preview.png)

## How to play

- **One currency.** Pierogi are your life, your money and your score. You start with twelve. Every tower costs one,
  and every pieróg a hand steals is gone. The last pieróg is not for sale.
- **Two taps.** Tap a doily (an empty round mat), then a tower in the dock. Both lanes that the doily guards light up
  when you tap it.
- **Moving is free.** Tap a tower, then an empty doily. It costs nothing, but the tower does nothing for 1.5 seconds
  on the way.
- **The clock starts with your first tower.** Until then it waits at 1:00.
- **Towers:** the spoon hits the nearest hand (weak on Auntie's wool), the soup slows both lanes (Grandpa's oven mitt
  ignores it), the cat lies on the nearest hand for four seconds, the carp slaps the toughest hand (and misses kids).
- **Win** by still having pierogi when the star comes out at 60 seconds. **Share** makes a picture of your table.

Keys: `1` to `4` pick a tower, `Esc` clears the selection, `R` plays again on the result card. Tab and Enter work on
the doilies and buttons. Everything also works with one thumb, and with reduced motion.

## How it was balanced

The game runs on a fixed 50 ticks per second simulation (`src/sim.ts`), separate from drawing, so it plays the same at
30, 60 and 144 frames per second. The numbers in `src/data.ts` were checked with bots (`src/bots.ts`, `tests/`):
nobody touching the table loses at 43 seconds, random towers win about 5% of the time, a player who knows the roles
and sees slow hands wins about 60%, and the best known result is 8 pierogi left. A bot that moves its towers without
stopping does not beat one that leaves them alone, because every move costs 1.5 seconds of work. On an open plate the
last hand arrives at 59.3 seconds, so the danger lasts until the star.

## Sources

- The first-star custom: [Wigilia, Wikipedia](https://en.wikipedia.org/wiki/Wigilia).
- No outside pictures, fonts or sounds. Everything is drawn on a canvas from shapes in `src/shapes.ts`, the fonts are
  the ones already on your device, and the sounds are made with the Web Audio API.

## How it was made

- **Design, simulation and shapes:** Claude Opus 5.5.
- **The page** (drawing, input, sound, share card, layout, checks, publishing): Claude Sonnet 5.5.
- **Agent:** Claude Code, running in OpenBot.
- **Tokens:** the number was not recorded, so it is not given here.

## Development

```sh
pnpm install
pnpm dev      # http://localhost:5173/
pnpm test     # balance, highlight and input tests
pnpm build    # typecheck and build to dist/
```

In development only, `?pose=finale` jumps to the last three seconds of a careful run and `?pose=won` to its end.
These helpers are not in the build.
