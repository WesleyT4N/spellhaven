// The duel's dev tools: `area hall` goes to a hall where nobody has fought yet, `queen` puts her at any stage of the duel, the
// snapshot a preview opens in, what is in the hall on the text map, and her lines for the script editor.
import { num } from '../../../dev/commands';
import { entryOf } from '../../../dev/scriptEntry';
import { stateIn } from '../../../game/here';
import { TILE } from '../../../game/area';
import type { World } from '../../../game/world';
import type { FeatureTools } from '../../kinds';
import { herself, newDuel } from '../rules/duel';
import { HALL, hallOpen } from '../rules/hall';
import { QUEEN, STAGES } from '../rules/tables';

/** Into the hall as if he had never been: she stands before her throne, and he comes in at the south. */
function intoHall(w: World): void {
  w.duel = newDuel();
  const hall = stateIn(w, HALL);
  hall.actors = hall.actors.filter(a => a.row !== QUEEN);
  w.mage.area = HALL;
  w.mage.x = hallOpen.start.x; w.mage.y = hallOpen.start.y; w.mage.dir = 'north';
}

export const queenTools: FeatureTools = {
  commands: {
    queen: { takes: '<1-4>', does: 'the mage queen has only the health left that this stage of the duel starts with (an edit; she is in the hall once a step has passed there)', run: ({ a, line }, out) => {
      const stage = STAGES[num(a, line) - 1];
      if (!stage) throw new Error(`"${line}": the duel has stages 1 to ${STAGES.length}`);
      out.edit(w => { const her = herself(w); if (!her) throw new Error(`"${line}": she is not there`); her.hp = Math.round(her.maxHp * stage.under); });
    } },
  },
  enter: { [HALL]: intoHall },
  recipes: [
    { id: 'queen', label: 'The mage queen: the duel', from: 'day-5', script: 'teach; give potion-blue 6; give potion-red 6; area hall; mana 999' },
  ],
  marks: w => (w.mage.area !== HALL ? [] : w.duel.spells.flatMap(p => ('y' in p ? [{ x: p.x, y: p.y, ch: p.kind === 'mark' ? 'x' : p.kind === 'ball' ? '*' : '@' }] : p.kind === 'wave' ? [{ x: p.x, y: p.gap - TILE, ch: '|' }, { x: p.x, y: p.gap + TILE, ch: '|' }] : []))),
  script: () => [
    entryOf({ id: 'queen.asks', section: 'Story', group: 'The mage queen', label: 'She asks for her tower back', who: 'The mage queen', note: 'The first time the mage comes up to her in her hall under the mine, before the duel. One page at a time.', max: 120, min: 2, most: 6 }),
  ],
};
