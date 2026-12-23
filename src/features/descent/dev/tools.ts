// The way down's dev tools: a script command that lights the seal or opens it, the snapshot a preview opens in, and its lines for
// the script editor.
import { num } from '../../../dev/commands';
import { entryOf } from '../../../dev/scriptEntry';
import type { FeatureTools } from '../../kinds';
import { SEAL_MENDED } from '../rules/tables';

const READY = 'teach; give potion-blue 6; give potion-red 6';

/** Every `floor 5` lays the floor out anew: the sixth has the seal in the middle of the map, clear of the HUD on a phone. */
const LAID = Array.from({ length: 6 }, () => 'floor 5').join('; ');

export const descentTools: FeatureTools = {
  commands: {
    way: { takes: '<0-1>', does: 'the way down to the mage queen: 0 the light is on the seal and it waits to be opened, 1 the stair is open (an edit)', run: ({ a, line }, out) => {
      const n = num(a, line);
      if (n !== 0 && n !== 1) throw new Error(`"${line}": the way is 0 (the seal waits) or 1 (open)`);
      out.edit(w => {
        w.floors.light = true;
        if (!w.story.done.includes(SEAL_MENDED)) w.story.done.push(SEAL_MENDED);
        w.descent = { told: true, open: n === 1, settles: 0 };
      });
    } },
  },
  recipes: [
    // before the seal with the light on it
    { id: 'way-seal', topic: 'queen', label: 'Way down: the seal', from: 'day-6', script: `${READY}; way 0; ${LAID}; mana 999` },
  ],
  script: () => [
    entryOf({ id: 'way.shines', section: 'Story', group: 'The mage queen', label: 'The light reaches the seal', note: 'At the top of the screen, the first time the mage leaves the tower\'s hill once the light burns on the spire and her seal in the mine is mended. It has to say where to go.', max: 66 }),
    entryOf({ id: 'way.open', section: 'Story', group: 'The mage queen', label: 'The old stair is open', note: 'At the top of the screen as the mage opens the seal. The stair can be taken there, on the mine\'s fifth floor, and from the mountain, beside the mine.', max: 66 }),
  ],
  preview: id => (id.startsWith('way.') ? 'toast' : null),
};
