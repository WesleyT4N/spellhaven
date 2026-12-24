// Areas as they stand now (src/game/areaVariants.ts): the same state always gives the very same Area, whoever asked for
// what in between, and an Area is made only once for each state.
import { strict as assert } from 'node:assert';
import type { Area } from '../src/game/area';
import { AreaVariants } from '../src/game/areaVariants';
import { town } from '../src/game/areas/town';
import { hill } from '../src/game/areas/hill';
import { areaIn } from '../src/game/here';
import { newGame, newWorld } from '../src/game/world';
import { must } from '../src/must';

let made = 0;
const make = (base: Area): Area => { made++; return { ...base }; };
const ask = (v: AreaVariants, base: Area, ...parts: Array<string | number | boolean | null>): Area => {
  v.on(base);
  for (const p of parts) v.by(p);
  return v.known() ?? v.keep(make(base));
};

// asked again, with other states and another area asked about in between
{
  const v = new AreaVariants();
  const a = ask(v, town, 1, true), b = ask(v, town, 2, true), c = ask(v, hill, 1, true);
  assert.equal(made, 3);
  assert.notEqual(a, b);
  assert.equal(c.id, hill.id);
  for (let i = 0; i < 3; i++) {
    assert.equal(ask(v, town, 1, true), a);
    assert.equal(ask(v, town, 1, true), a, 'asked twice running');
    assert.equal(ask(v, hill, 1, true), c);
    assert.equal(ask(v, town, 2, true), b);
  }
  assert.equal(made, 3, 'nothing was made a second time');
}
// a shorter or longer list of parts is another state, and so is another area with the same one
{
  const v = new AreaVariants();
  const none = ask(v, town), one = ask(v, town, 'thorns'), two = ask(v, town, 'thorns', 'logs');
  assert.equal(new Set([none, one, two]).size, 3);
  assert.equal(ask(v, town, 'thorns'), one, 'after a longer one');
  assert.equal(ask(v, town), none, 'after a shorter one');
  assert.equal(ask(v, town, 'thorns', 'logs'), two);
  assert.notEqual(ask(v, hill, 'thorns'), one);
}
// a state asked about and not kept is still not known the next time
{
  const v = new AreaVariants();
  assert.equal(v.on(town).by('a').known(), null);
  assert.equal(v.on(town).by('a').known(), null);
  const kept = v.keep({ ...town });
  assert.equal(v.on(town).by('a').known(), kept);
  assert.equal(v.on(town).by('b').known(), null);
}
// one with a limit lets the old ones go, never the one just made
{
  const v = new AreaVariants(4);
  for (let i = 0; i < 40; i++) { const a = ask(v, town, i); assert.equal(ask(v, town, i), a); }
}
// in the game: two Worlds asked by turns each keep their own town, tower and hill
{
  const grown = newWorld(3), young = newGame(3);
  for (const id of ['town', 'hill', 'tower', 'tower-workshop', 'forest', 'mountain']) {
    const a = areaIn(grown, id), b = areaIn(young, id);
    for (let i = 0; i < 3; i++) { assert.equal(areaIn(grown, id), a, id); assert.equal(areaIn(young, id), b, id); }
  }
  // and a change to the state gives another town, and back again the first one
  const before = areaIn(young, 'town'), inn = must(young.town.homes['inn'], 'the inn');
  inn.look = 'laid';
  const laid = areaIn(young, 'town');
  assert.notEqual(laid, before);
  inn.raised = 1;
  assert.notEqual(areaIn(young, 'town'), laid);
  inn.look = 'hut'; inn.raised = 0;
  assert.equal(areaIn(young, 'town'), before);
}
console.log('areaVariants ok');
