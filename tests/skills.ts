// The skill tree and levels: XP makes levels, each level after the first is a point, a point buys a skill whose
// earlier skill is learned, and each skill changes what it says. Also the save upgrade, and the grimoire's skills page.
import assert from 'node:assert/strict';
import { play } from '../src/dev/script';
import { BRANCHES, levelCost, MAX_LEVEL, SKILLS, TWIN_RUNES } from '../src/game/data/skills';
import { MAX_RUNES, spellRow } from '../src/game/data/spells';
import { eventsOf, type GameEvent } from '../src/game/events';
import { DODGE_REST, DODGE_STEPS } from '../src/game/mage';
import { grant, levelFill, levelOf, levelStart, skillPoints } from '../src/game/progress';
import { runeSlots } from '../src/game/runes';
import { loadSave, saveText } from '../src/game/save';
import { castTime, hasSkill, learnBlock, manaCost, skillMore, skillTimes } from '../src/game/skills';
import { newGame, newWorld, type World } from '../src/game/world';
import { NO_UI } from '../src/scenes/controls';
import { GrimoireOverlay } from '../src/scenes/overlays/grimoire';
import { must } from '../src/must';
import { obj, parseObj } from './helpers/json';

const refusals = (events: GameEvent[]): string[] => eventsOf(events, 'act-refused').map(e => `${e.act}:${e.reason}`);
const learned = (events: GameEvent[]): string[] => eventsOf(events, 'skill-learned').map(e => e.skill);

// ---- the table: one root, every other skill on a branch, each needing the one above it, so the tree is a tree
assert.equal(new Set(SKILLS.map(s => s.id)).size, SKILLS.length);
const roots = SKILLS.filter(s => !s.needs);
assert.deepEqual(roots.map(s => s.id), [TWIN_RUNES], 'Twin runes is the only root');
for (const s of SKILLS) {
  if (!s.needs) { assert.equal(s.branch, null); assert.equal(s.tier, 0); continue; }
  const above = must(SKILLS.find(x => x.id === s.needs), `${s.id} needs a skill that exists`);
  assert.equal(s.tier, above.tier + 1, `${s.id} sits one below ${above.id}`);
  assert.ok(s.branch && (above.branch === null || above.branch === s.branch), `${s.id} stays on its branch`);
  assert.ok(s.name.length <= 16 && s.about.length <= 56, `${s.id}: its words fit the skills page`);
}
for (const b of BRANCHES) {
  const tiers = SKILLS.filter(s => s.branch === b.id).map(s => s.tier).sort();
  assert.deepEqual(tiers, tiers.map((_, i) => i + 1), `${b.name} has one skill on each tier`);
}

// ---- levels: 20 XP to level 2, then 10 more each level, up to the level where every skill has been paid for
assert.deepEqual([levelOf(0), levelOf(levelCost(1) - 1), levelOf(levelCost(1)), levelOf(levelCost(1) + levelCost(2))], [1, 1, 2, 3]);
assert.equal(levelCost(1), 20);
assert.equal(MAX_LEVEL, SKILLS.length + 1);
assert.equal(levelOf(1e9), MAX_LEVEL);
for (let l = 1; l < MAX_LEVEL; l++) {
  assert.equal(levelOf(levelStart(l)), l);
  assert.equal(levelFill(levelStart(l)), 0);
  assert.ok(levelFill(levelStart(l + 1) - 1) < 1 && levelFill(levelStart(l + 1) - 1) > 0.9);
}
assert.equal(levelFill(levelStart(MAX_LEVEL) + 500), 1, 'a full bar at the top');

// ---- a new game: level 1, one rune slot, no point and no skill
let w = newGame();
play(w, 'wait 90'); // (he walks in by himself first, and nothing asked of him counts until he is in)
assert.deepEqual([levelOf(w.progress.xp), skillPoints(w.progress), w.progress.skills, runeSlots(w)], [1, 0, [], 1]);
// a plain world (no story) starts with Twin runes, which cost it nothing
assert.deepEqual([newWorld().progress.skills, skillPoints(newWorld().progress), runeSlots(newWorld())], [[TWIN_RUNES], 0, MAX_RUNES]);

// with no point, nothing can be learned
assert.deepEqual(refusals(play(w, `learn ${TWIN_RUNES}`)), ['learn:points']);
// XP paid out levels him up once, says how many points he has, and a grant that crosses two levels says the last
let events: GameEvent[] = [];
grant(w, events, { xp: levelCost(1) - 1 });
assert.equal(eventsOf(events, 'level-up').length, 0);
grant(w, events, { xp: 1 });
assert.deepEqual(eventsOf(events, 'level-up'), [{ type: 'level-up', level: 2, points: 1 }]);
events = [];
grant(w, events, { xp: levelCost(2) + levelCost(3) });
assert.deepEqual(eventsOf(events, 'level-up'), [{ type: 'level-up', level: 4, points: 3 }]);

// the tree's first skill is the only one open: the rest wait for it
for (const s of SKILLS.filter(x => x.needs)) assert.equal(learnBlock(w, s.id), 'locked', `${s.id} waits for Twin runes`);
assert.deepEqual(refusals(play(w, 'learn sturdy; learn nothing')), ['learn:locked', 'learn:unknown']);
events = play(w, `learn ${TWIN_RUNES}`);
assert.deepEqual(learned(events), [TWIN_RUNES]);
assert.deepEqual(eventsOf(events, 'skill-learned')[0], { type: 'skill-learned', skill: TWIN_RUNES, points: 2 });
assert.equal(runeSlots(w), MAX_RUNES, 'Twin runes is the second rune slot');
assert.deepEqual(refusals(play(w, `learn ${TWIN_RUNES}`)), ['learn:done']);
// a branch goes in order: its second skill waits for its first
assert.deepEqual(refusals(play(w, 'learn nimble')), ['learn:locked']);
assert.deepEqual(learned(play(w, 'learn sturdy; learn nimble')), ['sturdy', 'nimble']);
assert.equal(skillPoints(w.progress), 0);
assert.deepEqual(refusals(play(w, 'learn power')), ['learn:points']);
assert.equal(w.progress.spent, 3);

// ---- what each skill does
const withSkills = (...ids: string[]): World => {
  const x = newWorld(3);
  x.progress.xp = levelStart(MAX_LEVEL);
  play(x, 'calm');
  for (const id of ids) assert.deepEqual(learned(play(x, `learn ${id}`)), [id], `learns ${id}`);
  return x;
};
const all = withSkills('quick-casting', 'thrift', 'deep-well', 'sturdy', 'nimble', 'power', 'green-thumb', 'woodcraft', 'good-neighbour');
const none = newWorld(3);
// health and mana: more of each at once
assert.equal(all.mage.maxHp, none.mage.maxHp + 20);
assert.equal(all.mage.maxMana, none.mage.maxMana + 20);
assert.equal(all.mage.mana, all.mage.maxMana, 'the new mana comes full');
// casting: a quarter faster and a quarter cheaper
const fireball = spellRow('fireball');
assert.equal(castTime(all, fireball.castSteps), Math.round(fireball.castSteps * 0.75));
assert.equal(manaCost(all, fireball.mana), Math.round(fireball.mana * 0.75));
assert.deepEqual([castTime(none, fireball.castSteps), manaCost(none, fireball.mana)], [fireball.castSteps, fireball.mana]);
let cast = eventsOf(play(all, 'face e; rune 1; cast'), 'cast-start');
assert.equal(must(cast[0], 'a cast').steps, Math.round(fireball.castSteps * 0.75), 'the cast is shorter');
assert.equal(all.mage.maxMana - all.mage.mana, Math.round(fireball.mana * 0.75), 'and cheaper');
cast = eventsOf(play(none, 'face e; rune 1; cast'), 'cast-start');
assert.equal(must(cast[0], 'a cast').steps, fireball.castSteps);
// dodging: the rest after a dodge is halved
play(all, 'wait 60; dodge');
assert.equal(all.mage.dodgeCd, DODGE_STEPS + Math.round(DODGE_REST / 2));
// fighting, crops, wood and requests read their numbers
assert.deepEqual([skillTimes(all, 'damage'), skillMore(all, 'harvest'), skillMore(all, 'logs'), skillTimes(all, 'requestGold')], [1.25, 1, 1, 1.5]);
assert.deepEqual([skillTimes(none, 'damage'), skillMore(none, 'harvest'), skillMore(none, 'logs'), skillTimes(none, 'requestGold')], [1, 0, 0, 1]);
assert.ok(hasSkill(all, TWIN_RUNES) && all.progress.skills.length === SKILLS.length);
assert.equal(skillPoints(all.progress), 1, 'the top level pays for every skill: a plain world had Twin runes free, so one is left');

// a Power fireball hits harder than a plain one, on the same dummy
const hitFor = (x: World): number => {
  play(x, 'monster bramble-imp 0 0; mana 99');
  const imp = must(x.areas[x.mage.area]?.actors.find(a => a.kind === 'monster'), 'the imp');
  imp.x = x.mage.x + 40; imp.y = x.mage.y; imp.hp = imp.maxHp = 999;
  const hurt = eventsOf(play(x, 'face e; rune 1; cast; wait 90'), 'actor-hurt').filter(e => e.actor === imp.id);
  return must(hurt[0], 'the fireball hit the imp').amount;
};
const power = withSkills('sturdy', 'nimble', 'power'), plain = withSkills();
assert.equal(hitFor(power), hitFor(plain) * 1.25);

// ---- a save keeps the skills and the points spent; an older save with the second slot keeps it as Twin runes
const loaded = must(loadSave(saveText(w)), 'a save');
assert.deepEqual([loaded.progress.skills, loaded.progress.spent, runeSlots(loaded)], [[TWIN_RUNES, 'sturdy', 'nimble'], 3, MAX_RUNES]);
const old = parseObj(saveText(newWorld()));
const oldWorld = obj(old.world), oldProgress = obj(oldWorld.progress);
old.version = 15; oldWorld.version = 15;
oldProgress.xp = levelStart(3); oldProgress.unlocks = ['rune-slot-2', 'brewing'];
delete oldProgress.skills; delete oldProgress.spent;
const up = must(loadSave(JSON.stringify(old)), 'an older save brought up to date');
assert.deepEqual([up.progress.skills, up.progress.unlocks, skillPoints(up.progress), runeSlots(up)], [[TWIN_RUNES], ['brewing'], 2, MAX_RUNES]);
oldProgress.unlocks = [];
const noSlot = must(loadSave(JSON.stringify(old)), 'an older save without the slot');
assert.deepEqual([noSlot.progress.skills, runeSlots(noSlot)], [[], 1]);

// ---- the grimoire's skills page asks for a skill with the `learn` act, and only asks
const asked: unknown[] = [];
w = newGame();
w.progress.xp = levelStart(2);
const book = new GrimoireOverlay(w, a => asked.push(a));
book.update({ ...NO_UI, right: true }); // to the skills page
assert.equal(book.page, 'skills');
book.update({ ...NO_UI, confirm: true }); // the root is chosen first
assert.deepEqual(asked, [{ kind: 'learn', skill: TWIN_RUNES }]);
assert.equal(w.progress.skills.length, 0, 'the page changes nothing by itself');
book.update({ ...NO_UI, cancel: true });
console.log('skills: ok');
