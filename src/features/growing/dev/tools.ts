// The growing town's dev tools: script commands that put it at any stage, the snapshots a preview opens in, its lines for the
// script editor (script.ts) and what the bot does about it (errands.ts).
import { num } from '../../../dev/commands';
import type { FeatureTools } from '../../kinds';
import { xpFor } from '../rules/levels';
import { HOMES, NEWCOMERS, WILDS } from '../rules/tables';
import { beginTown } from '../rules/town';
import { growingErrands } from './errands';
import { growingPreview, growingScript } from './script';

export const growingTools: FeatureTools = {
  commands: {
    grow: { takes: '', does: "start the growing town over: four huts, the tower's hill gone wild (an edit)", run: (_, out) => { out.edit(beginTown); } },
    townxp: { takes: '<n>', does: 'the growing town has n town XP, all told (an edit)', run: ({ a, line }, out) => {
      const n = num(a, line);
      out.edit(w => { w.town.xp = n; });
    } },
    townlevel: { takes: '<n>', does: 'the growing town has just reached level n: each level after the first is one building to begin (an edit)', run: ({ a, line }, out) => {
      const n = num(a, line);
      out.edit(w => { w.town.xp = xpFor(n); });
    } },
    lay: { takes: '<home>', does: "give the load of stone beside the mage to a home, as the list does", run: ({ a }, out) => { out.press({ act: { kind: 'lay', home: a ?? '' } }); } },
    build: { takes: '<building> <hut|0-3|stone>', does: 'put a home of the growing town at a stage: a hut, its stones laid with so many courses up, or finished; `bathhouse` and `waygate` belong to the newcomers (an edit)', run: ({ a, b, line }, out) => {
      const id = a ?? '', own = NEWCOMERS.find(n => n.building === id);
      if (!own && !HOMES.some(h => h.id === id)) throw new Error(`"${line}": "${id}" is not a building of the growing town`);
      const raised = b === 'hut' || b === 'stone' ? 0 : num(b, line);
      out.edit(w => {
        if (own) w.town.newcomers[own.id] = { look: b === 'stone' ? 'stone' : 'laid', raised };
        else w.town.homes[id] = { look: b === 'hut' ? 'hut' : b === 'stone' ? 'stone' : 'laid', raised };
      });
    } },
    welcome: { takes: '<sela|orrin>', does: 'say which traveller builds first, as the choice between them does', run: ({ a }, out) => { out.press({ act: { kind: 'welcome', who: a ?? '' } }); } },
    unwild: { takes: '[patch]', does: "clear a wild patch of the tower's hill, or all of them (an edit)", run: ({ a, line }, out) => {
      if (a !== undefined && !WILDS.some(p => p.id === a)) throw new Error(`"${line}": "${a}" is not a wild patch (${WILDS.map(p => p.id).join(', ')})`);
      out.edit(w => { w.town.cleared = WILDS.map(p => p.id).filter(id => a === undefined || id === a || w.town.cleared.includes(id)); });
    } },
  },
  recipes: [
    // the growing town: a job away from its first level, on the evening Tobin's field wants water; a load of stone to give to
    // a home at once, and gold for the tower's first repairs; then the same town a good deal later, with the first newcomer's building up, and with both
    { id: 'town-level', topic: 'growing', label: 'A job from the first level', from: 'day-2', script: 'grow; townxp 29; area town; teach; job tobin-plots; take tobin-plots; tp 7.5 22.6; face n; mana 999' },
    { id: 'growing-town', topic: 'growing', label: 'The first stones', from: 'day-2', script: 'grow; build farmhouse stone; townlevel 3; gold 400; give firewood 12; give ore 12; give thorn 8; give shroom 6; area town; tp 26.6 18.3; face n' },
    { id: 'growing-bath', topic: 'growing', label: 'With a bathhouse', from: 'day-5', script: 'grow; build inn stone; build farmhouse stone; build smithy stone; townlevel 7; build bathhouse stone; build waygate 0; upgrade pot; unwild fallen; unwild door-weeds; unwild briars; gold 300; give ore 12; area town; tp 36.2 19.4; face e' },
    { id: 'growing-gate', topic: 'growing', label: 'With bath and way gate', from: 'day-5', script: 'grow; build inn stone; build farmhouse stone; build smithy stone; build cottage stone; townlevel 7; build bathhouse stone; build waygate stone; unwild; gold 300; give ore 12; area town; tp 43 18.6; face n' },
  ],
  script: growingScript,
  preview: growingPreview,
  errands: growingErrands,
};
