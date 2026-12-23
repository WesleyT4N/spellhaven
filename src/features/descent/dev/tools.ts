// The way down's dev tools: a script command that opens it as far as any of its rooms, the snapshots a preview opens in, and its
// lines for the script editor.
import { num } from '../../../dev/commands';
import { entryOf } from '../../../dev/scriptEntry';
import type { FeatureTools } from '../../kinds';
import { CAMP_SPELL, SEAL_MENDED, TRIALS } from '../rules/tables';

const READY = 'teach; give potion-blue 6; give potion-red 6';

/** Every `floor 5` lays the floor out anew: the sixth has the seal in the middle of the map, clear of the HUD on a phone. */
const LAID = Array.from({ length: 6 }, () => 'floor 5').join('; ');

export const descentTools: FeatureTools = {
  commands: {
    way: { takes: '<0-6>', does: 'the way down to the mage queen is open so far: 0 the light is on the seal and it waits to be opened, 1 the stair is open, 2 to 5 the camp\'s door and then each trial but the last is done too, 6 all four trials (an edit)', run: ({ a, line }, out) => {
      const n = num(a, line);
      if (n < 0 || n > TRIALS.length + 2) throw new Error(`"${line}": the way has stages 0 to ${TRIALS.length + 2}`);
      out.edit(w => {
        w.floors.light = true;
        w.story.done = w.story.done.filter(k => k !== CAMP_SPELL);
        if (!w.story.done.includes(SEAL_MENDED)) w.story.done.push(SEAL_MENDED);
        if (n >= 2) w.story.done.push(CAMP_SPELL);
        w.descent = { told: true, open: n >= 1, solved: TRIALS.slice(0, Math.max(0, n - 2)), won: false, wave: 0, rest: 0 };
      });
    } },
  },
  recipes: [
    // before the seal with the light on it; then inside each room, with nothing in it done
    { id: 'way-seal', topic: 'queen', label: 'Way down: the seal', from: 'day-6', script: `${READY}; way 0; ${LAID}; mana 999` },
    { id: 'way-camp', topic: 'queen', label: 'Way down: the camp', from: 'day-6', script: `${READY}; way 1; area camp; mana 999` },
    { id: 'way-stones', topic: 'queen', label: 'Way down: the four stones', from: 'day-6', script: `${READY}; way 2; area four-stones; mana 999` },
    { id: 'way-gallery', topic: 'queen', label: 'Way down: the gallery', from: 'day-6', script: `${READY}; way 6; area gallery; mana 999` },
  ],
  script: () => [
    entryOf({ id: 'way.shines', section: 'Story', group: 'The mage queen', label: 'The light reaches the seal', note: 'At the top of the screen, the first time the mage leaves the tower\'s hill once the light burns on the spire and her seal in the mine is mended. It has to say where to go.', max: 66 }),
    entryOf({ id: 'way.open', section: 'Story', group: 'The mage queen', label: 'The old stair is open', note: 'At the top of the screen as the mage opens the seal. The stair can be taken there, on the mine\'s fifth floor, and from the mountain, beside the mine.', max: 66 }),
  ],
  preview: id => (id.startsWith('way.') ? 'toast' : null),
};
