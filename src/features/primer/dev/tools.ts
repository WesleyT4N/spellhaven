// The casting lessons' dev tools: a script command that puts a game back to one of them, and a snapshot for each.
import { LESSONS } from '../../../game/data/story';
import { requestRow } from '../../../game/data/requests';
import { isShapeId } from '../../../game/data/spells';
import { leaves } from '../../../game/goals';
import { openRequest } from '../../../game/requests';
import { setPropStage } from '../../../game/stages';
import { learnShape } from '../../../game/runes';
import type { World } from '../../../game/world';
import type { FeatureTools } from '../../kinds';

/** Give the mage a lesson's job afresh: open, taken, and what it changes as it was before anybody cast at it. */
function again(world: World, request: string): void {
  const row = requestRow(request);
  if (!row) return;
  delete world.requests.byId[request];
  for (const g of leaves(row.goal)) if (g.kind === 'tag' && g.target.kind === 'prop' && g.stage) setPropStage(world, row.area, g.target.id, 0);
  openRequest(world, [], request);
  const st = world.requests.byId[request];
  if (st) st.taken = true;
}

export const primerTools: FeatureTools = {
  commands: {
    lesson: { takes: '<beat>', does: "put a guided game back at a casting lesson (`lantern`, `field`, `boulder`, `washing` or Old Fen's `practice`), its job taken; the first day's later ones are taken too (an edit)", run: ({ a, line }, out) => {
      const at = LESSONS.findIndex(l => l.beat === a), first = LESSONS[at];
      if (!first) throw new Error(`"${line}": "${a}" is not a lesson (${LESSONS.map(l => l.beat).join(', ')})`);
      out.edit(w => {
        w.story.beat = first.beat;
        for (const l of first.beat === 'practice' ? [first] : LESSONS.slice(at).filter(m => m.beat !== 'practice')) again(w, l.request);
      });
    } },
    learnt: { takes: '<shape>', does: 'learn a shape as if Old Fen or the rune stone had just taught it: its button is pointed out until it is cast (an edit)', run: ({ a, line }, out) => {
      const shape = a ?? '';
      if (!isShapeId(shape)) throw new Error(`"${line}": "${shape}" is not a shape`);
      out.edit(w => { learnShape(w, [], shape, 'fen'); w.primer.fresh = { shape, day: w.time.day }; });
    } },
  },
  recipes: [
    { id: 'lessons', topic: 'lessons', label: 'From the start, in the square', from: 'square', script: 'clear' },
    { id: 'lesson-fire', topic: 'lessons', label: "Fire: Wick's lantern", from: 'first-jobs', script: 'lesson lantern; clock 10:00; tp 19 17.4; face n; mana 100; wait 2' },
    { id: 'lesson-water', topic: 'lessons', label: "Water: Tobin's field", from: 'first-jobs', script: 'lesson field; clock 10:40; tp 5 22.3; face e; mana 100; wait 2' },
    { id: 'lesson-earth', topic: 'lessons', label: "Earth: Isolde's boulder", from: 'first-jobs', script: 'lesson boulder; clock 11:20; tp 37.6 13.8; face n; mana 100; wait 2' },
    { id: 'lesson-wind', topic: 'lessons', label: "Wind: Maren's washing", from: 'first-jobs', script: 'lesson washing; clock 12:00; tp 17 11; face n; mana 100; wait 2' },
    { id: 'lesson-shapes', topic: 'lessons', label: "Bolt and spray: Fen's targets", from: 'day-2', script: 'area town; lesson practice; clock 9:00; tp 27.6 18.2; face e; mana 100; wait 2' },
    { id: 'lesson-new-shape', topic: 'lessons', label: 'A shape just learned: Ring', from: 'day-3', script: 'area town; clock 9:00; learnt ring; tp 20 17; face s; mana 100; wait 2' },
  ],
};
