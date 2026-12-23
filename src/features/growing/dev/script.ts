// The growing town's entries of the script (script/script.json, `growth.*`): when each is read, and the screen the script
// editor shows it on.
import { entryOf, REMARK, type EntryRow, type ScriptEntry } from '../../../dev/scriptEntry';
import { villagerRow } from '../../../game/data/villagers';
import { setPropStage } from '../../../game/requests';
import { newGame } from '../../../game/world';
import { keysOf } from '../../../guards';
import type { Overlay } from '../../../scenes/overlays/overlay';
import { HomesOverlay } from '../look/homes';
import { TravellersOverlay } from '../look/travellers';
import { xpFor } from '../rules/levels';
import { HOMES, NEWCOMERS, WAYS } from '../rules/tables';

const nameOf = (id: string): string => villagerRow(id)?.name ?? id;

export function growingScript(): ScriptEntry[] {
  const out: ScriptEntry[] = [], add = (e: EntryRow): void => { out.push(entryOf(e)); };
  const growing = { section: 'Town', group: 'The growing town' }, top = 'Pops up at the top of the screen';
  for (const id of [...HOMES.map(h => h.id), ...NEWCOMERS.map(n => n.building)]) {
    add({ ...growing, id: `growth.laid.${id}`, label: `Stones laid: ${id}`, note: `${top}: the stones for this building have been laid, and wait for the mage's spells.`, max: 60 });
  }
  add({ ...growing, id: 'growth.level', label: 'The town reaches a level', note: `${top} once enough jobs are finished and nights are won. {n} is the level.`, max: 60, tokens: ['{n}'] });
  add({ ...growing, id: 'growth.stones', label: 'A load of stone arrives', note: `${top} right after the town reaches a level. The mage uses it to choose whose home is built in stone.`, max: 60 });
  add({ ...growing, id: 'growth.plans.title', label: "The town's plans", note: 'The heading over the same list while there is no stone to give yet.', max: 24 });
  add({ ...growing, id: 'growth.lay.title', label: 'The choice of whose home is next', note: 'The heading over the list of homes.', max: 24 });
  add({ ...growing, id: 'growth.lay.button', label: 'Its button', note: 'Gives the load of stone to the chosen home.', max: 16 });
  add({ ...growing, id: 'growth.lay.cat', label: 'The inn has to wait', who: 'Maren', note: "In place of what Maren says of her new inn, while Wick's cat is stuck on its roof.", max: 64 });
  for (const h of HOMES) add({ ...growing, id: `growth.${h.id}.offer`, label: `What the new ${h.id} will do`, who: nameOf(h.owner), note: 'Beside the picture of the house, in the choice of whose home is next. Its owner is speaking.', max: 76 });
  add({ ...growing, id: 'growth.travellers', label: 'The travellers arrive', note: `${top} at the first level after every home is stone.`, max: 60 });
  add({ ...growing, id: 'growth.travellers.wait', label: 'A traveller with no stones yet', who: 'Sela or Orrin', note: 'Over their head when the mage talks to them before the town has a level to build from. Only in a game saved before the town had levels.', max: REMARK });
  for (const b of [...HOMES.map(h => h.boon), ...NEWCOMERS.map(n => n.boon)]) {
    if (b.id !== 'way') add({ ...growing, id: `growth.woke.${b.id}`, label: `A building wakes: ${b.id}`, note: `${top} when a spell wakes this building's magic for the day: what it does.`, max: 60 });
  }
  for (const el of keysOf(WAYS)) add({ ...growing, id: `growth.way.${el}`, label: `The way gate, lit with ${el}`, note: `${top}: where the gate leads now.`, max: 60 });
  add({ ...growing, id: 'growth.bathed', label: 'Out of the bath', note: `${top} after a dip in the hot pool: what it did.`, max: 60 });
  add({ ...growing, id: 'growth.hill', label: 'The hill is clear', note: `${top} when the last overgrown patch by the tower is cleared.`, max: 60 });
  add({ ...growing, id: 'growth.choose.title', label: 'The choice between the travellers', note: 'The heading over the two of them.', max: 24 });
  add({ ...growing, id: 'growth.choose.stay', label: 'Its button', note: 'On the traveller picked: they start to build. The other one builds after them.', max: 14 });
  for (const n of NEWCOMERS) {
    add({ ...growing, id: `growth.${n.id}.offer`, label: `${n.name} says what they would build`, who: n.name, note: 'On their card in the choice between the travellers.', max: 84 });
    add({ ...growing, id: `growth.${n.id}.next`, label: `${n.name}, waiting for a turn`, who: n.name, note: 'Over their head when the mage talks to them while the other traveller builds first.', max: REMARK });
    add({ ...growing, id: `growth.${n.id}.site`, label: `${n.name}, while it is being built`, who: n.name, note: 'Over their head when the mage talks to them.', max: REMARK });
    add({ ...growing, id: `growth.${n.id}.home`, label: `${n.name}, once it stands`, who: n.name, note: 'Over their head when the mage talks to them. It should hint at the spells it answers to.', max: REMARK });
  }
  return out;
}

export function growingPreview(id: string): (() => Overlay) | 'toast' | null {
  const [family, key = '', part] = id.split('.');
  if (family !== 'growth') return null;
  // the choice of whose home is next, open on the home whose owner is speaking
  if (key === 'plans') return () => new HomesOverlay(newGame(1), () => undefined);
  if (key === 'lay' || (part === 'offer' && HOMES.some(h => h.id === key))) return () => {
    const world = newGame(1);
    world.town.xp = xpFor(2);
    if (part === 'cat') setPropStage(world, 'town', 'cat-roof', 1);
    return new HomesOverlay(world, () => undefined, key === 'lay' ? 'inn' : key);
  };
  // the travellers' own words are on their cards
  if (key === 'choose' || part === 'offer') return () => new TravellersOverlay(key, () => undefined);
  // everything else (and a remark over a head) is a line on the picture
  return 'toast';
}
