// The dev tools of the night she attacks: a script command that puts it at any of its stages, the snapshots a preview opens in,
// and its lines for the script editor.
import { entryOf } from '../../../dev/scriptEntry';
import type { GameEvent } from '../../../game/events';
import { DaySummaryOverlay } from '../../../scenes/overlays/daySummary';
import { newWorld } from '../../../game/world';
import { letOut, shelterAll } from '../../../game/defense/night';
import { stateIn } from '../../../game/here';
import type { FeatureTools } from '../../kinds';
import { HALL } from '../rules/tables';

const READY = 'teach; give potion-blue 6; give potion-red 6';
const PHASES = ['before', 'on', 'won', 'dawn', 'over'] as const;
const DONE: Extract<GameEvent, { type: 'day-ended' }> = { type: 'day-ended', day: 12, reason: 'dawn', minutes: 960, gold: 40, xp: 60 };

export const siegeTools: FeatureTools = {
  commands: {
    siege: { takes: '<before|on|won|dawn|over>', does: 'the night the queen attacks: before it (he sees it begin as he comes into her hall), on (he has to be in her hall), on with her already beaten (it ends as he leaves her hall), the morning after with everybody still in the inn, or long over (an edit)', run: ({ a, line }, out) => {
      const phase = PHASES.find(p => p === a);
      if (!phase) throw new Error(`"${line}": siege is one of ${PHASES.join(', ')}`);
      out.edit(w => {
        const won = phase !== 'before' && phase !== 'on';
        w.defense.over = phase === 'dawn' || phase === 'over';
        w.siege = { phase: phase === 'won' ? 'on' : phase, shown: phase !== 'before', wait: 0 };
        w.duel.phase = won ? 'over' : 'waits';
        if (won) { const hall = stateIn(w, HALL); hall.actors = hall.actors.filter(x => x.kind !== 'monster'); }
        if (phase === 'dawn') shelterAll(w); else while (letOut(w));
      });
    } },
  },
  recipes: [
    // on the mountain before the open stair; in the queen's hall with her gone; and in the town the morning after
    { id: 'siege-begins', topic: 'queen', label: 'Last attack: it begins', from: 'day-6', script: `${READY}; way 1; siege before; area mountain; tp 12.1 7.4; face north; mana 999` },
    { id: 'siege-ends', topic: 'queen', label: 'Last attack: she is gone', from: 'day-6', script: `${READY}; way 1; area hall; siege won; mana 999` },
    { id: 'siege-dawn', topic: 'queen', label: 'Last attack: next morning', from: 'day-6', script: `${READY}; way 1; siege dawn; area mountain; tp 12.1 7.4; mana 999` },
  ],
  script: () => [
    entryOf({ id: 'siege.gathers', section: 'Story', group: 'The mage queen', label: 'Her monsters attack the town', note: 'A cutscene, the first time the mage goes down the old stair: the monsters at the east gate, the shield opening over the inn, and how it holds. One line for each. It has to say that nobody is in danger, however long he takes.', max: 110, min: 3, most: 3, tokens: ['{town}', '{name}'] }),
    entryOf({ id: 'siege.breaks', section: 'Story', group: 'The mage queen', label: 'Her monsters go home', note: 'A cutscene, as the mage leaves the hall after beating her: the monsters round the shield stop, and then they leave. One line for each.', max: 110, min: 2, most: 2, tokens: ['{town}', '{name}'] }),
    entryOf({ id: 'siege.morning', section: 'Story', group: 'The mage queen', label: 'The page after that night', note: 'The day\'s page after the night he beat her. The first line is its title.', max: 44, min: 2, most: 3 }),
    entryOf({ id: 'siege.paused', section: 'Story', group: 'The mage queen', label: 'He came back up', note: 'At the top of the screen when the mage comes back up without beating her.', max: 66 }),
    entryOf({ id: 'siege.again', section: 'Story', group: 'The mage queen', label: 'He goes down again', note: 'At the top of the screen when the mage goes down the old stair again.', max: 66 }),
    entryOf({ id: 'siege.over', section: 'Story', group: 'The mage queen', label: 'The shield goes down', note: 'At the top of the screen the morning after, as the mage reaches the inn and everybody comes out.', max: 66 }),
  ],
  preview: id => (id === 'siege.morning' ? () => new DaySummaryOverlay(DONE, newWorld(1)) : id === 'siege.gathers' || id === 'siege.breaks' ? 'page' : id.startsWith('siege.') ? 'toast' : null),
};
