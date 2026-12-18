// What a tap does. Pure: no DOM, no clock. The page asks `tap()`, then runs the command and keeps the new selection.

import type { Slot, TowerType } from './data.ts';
import { canMove, canPlace, isFree, towerAt } from './sim.ts';
import type { Game } from './sim.ts';

export type Tap =
  | { kind: 'slot'; slot: Slot }
  | { kind: 'dock'; type: TowerType }
  | { kind: 'table' }
  | { kind: 'escape' };

export type Command =
  | { do: 'place'; slot: Slot; type: TowerType }
  | { do: 'move'; from: Slot; to: Slot };

/** pickEmpty: a tower was tapped in the dock with no empty doily chosen. lastPierog: the last pieróg is not for sale. busy: the tower is still carried. */
export type Hint = 'pickEmpty' | 'lastPierog' | 'busy';

export interface Outcome { selected: Slot | null; command?: Command; hint?: Hint }

export function tap(selected: Slot | null, what: Tap, g: Game): Outcome {
  if (what.kind === 'table' || what.kind === 'escape') return { selected: null };

  if (what.kind === 'slot') {
    const slot = what.slot;
    if (selected === null) return { selected: slot };
    if (selected === slot) return { selected: null };
    if (isFree(g, selected) || isFree(g, slot)) {
      // A tower is selected and the doily is empty: carry it there. Otherwise just select the new doily.
      if (!isFree(g, selected) && isFree(g, slot)) {
        if (canMove(g, selected, slot)) return { selected: null, command: { do: 'move', from: selected, to: slot } };
        return { selected, hint: 'busy' };
      }
      return { selected: slot };
    }
    return { selected: slot }; // two towers: select the other one
  }

  // A tower from the dock needs an empty doily to be chosen first.
  if (selected === null || towerAt(g, selected)) return { selected, hint: 'pickEmpty' };
  if (!canPlace(g, selected)) return { selected, hint: 'lastPierog' };
  return { selected: null, command: { do: 'place', slot: selected, type: what.type } };
}
