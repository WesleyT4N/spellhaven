// The mine's dev tools: the script command that goes to a floor, the snapshots a preview opens in, and its rocks on the
// text map.
import { num } from '../../dev/commands';
import { dropFlights } from '../../game/flights';
import type { World } from '../../game/world';
import type { FeatureTools } from '../kinds';
import { floorOf, isBroken, MINE } from './rules/floor';
import { enterFloor } from './rules/mine';

/** Down into the mine at floor `n`, as the mouth or the lift take him: a fresh floor, at its ladder. */
function intoMine(w: World, n: number): void {
  w.mage.area = MINE;
  const at = enterFloor(w, n, []);
  w.mage.x = at.x; w.mage.y = at.y;
  dropFlights(w);
}

export const mineTools: FeatureTools = {
  commands: {
    floor: { takes: '<n>', does: 'put the mage at the ladder of a fresh floor n of the mine (an edit, as the mouth or lift would)', run: ({ a, line }, out) => {
      const n = Math.max(1, Math.round(num(a, line)));
      out.edit(w => intoMine(w, n));
    } },
  },
  // the mine is a fresh floor each time: `area mine` goes down to its first floor, as the mouth does
  enter: { [MINE]: w => intoMine(w, 1) },
  recipes: [
    { id: 'mountain', topic: 'mine', label: 'Outside, by its mouth', from: 'day-5', script: 'floor 5; area mountain; clock 9:00' },
    { id: 'mine', topic: 'mine', label: 'Floor 1', from: 'day-5', script: 'area mine' },
    { id: 'mine-deep', topic: 'mine', label: 'Floor 6, a deep one', from: 'day-5', script: 'floor 6' },
    { id: 'mine-traps', topic: 'mine', label: 'Traps and domes on floor 6', from: 'day-5', script: 'give trap 3; give ward 2; give barrier 2; bar trap 2; bar ward 3; bar barrier 4; floor 6; mana 999' },
  ],
  marks: w => (w.mage.area !== MINE ? [] : floorOf(w).rocks.filter(r => !isBroken(w, r)).map(r => ({ x: r.x, y: r.y - 1, ch: 'r' }))),
};
