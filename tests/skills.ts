// The skill tree and levels: XP makes levels, each level after the first is a point, a skill costs one
// to three points and, but for the first of each branch, opens after a skill above it, and each skill changes what it says. Also the save upgrade, and the grimoire's skills page.
import assert from 'node:assert/strict';
import { play } from '../src/dev/script';
import { BRANCHES, levelCost, MAX_LEVEL, SKILLS, TWIN_RUNES } from '../src/game/data/skills';
import { MAX_RUNES, spellRow } from '../src/game/data/spells';
import { eventsOf, type GameEvent } from '../src/game/events';
import { landEffect } from '../src/game/effects';
import { IDLE } from '../src/game/intent';
import { DODGE_REST, DODGE_STEPS } from '../src/game/mage';
import { grant, levelFill, levelOf, levelStart, skillPoints } from '../src/game/progress';
import { runeSlots } from '../src/game/runes';
import { loadSave, saveText } from '../src/game/save';
import { removeMonsters, spawnMonster } from '../src/game/monsters';
import { BREATH_SAFE, castTime, hasSkill, learnBlock, manaCost, sellPrice, skillMore, skillRow, skillTimes } from '../src/game/skills';
import { addFriendship } from '../src/game/villagers';
import { newGame, newWorld, stepWorld, type World } from '../src/game/world';
import { NO_UI } from '../src/scenes/controls';
import { GrimoireOverlay } from '../src/scenes/overlays/grimoire';
import { must } from '../src/must';
import { obj, parseObj } from './helpers/json';

const refusals = (events: GameEvent[]): string[] => eventsOf(events, 'act-refused').map(e => `${e.act}:${e.reason}`);
const learned = (events: GameEvent[]): string[] => eventsOf(events, 'skill-learned').map(e => e.skill);

// ---- the table: three branches, each skill but a branch's first opened by one just above it on its side
assert.equal(new Set(SKILLS.map(s => s.id)).size, SKILLS.length);
assert.deepEqual(SKILLS.filter(s => !s.needs.length).map(s => s.branch), BRANCHES.map(b => b.id), 'each branch has one skill open from the start');
for (const s of SKILLS) {
  assert.ok(Number.isInteger(s.cost) && s.cost >= 1 && s.cost <= 3, `${s.id} costs one to three points`);
  if (!s.needs.length) assert.equal(s.tier, 1);
  for (const id of s.needs) {
    const above = must(SKILLS.find(x => x.id === id), `${s.id} needs a skill that exists`);
    assert.equal(s.tier, above.tier + 1, `${s.id} sits one below ${above.id}`);
    assert.ok(above.branch === s.branch, `${s.id} stays on its branch`);
    assert.ok(!s.side || !above.side || s.side === above.side, `${s.id} stays on its side of the branch`);
    assert.ok(above.cost <= s.cost, `${s.id} costs no less than what opens it`);
  }
  assert.ok(s.name.length <= 16 && s.about.length <= 56, `${s.id}: its words fit the skills page`);
}
for (const b of BRANCHES) {
  const places = SKILLS.filter(s => s.branch === b.id).map(s => `${s.tier}${s.side ?? ''}`).sort();
  assert.deepEqual(places, ['1', '2left', '2right', '3left', '3right', '4', ...(b.id === 'magic' ? ['5'] : [])], `${b.name} is one skill, two pairs and one at the foot, and Magic has one more`);
}
// Twin runes, the second rune slot, comes in the middle of the game (Wes): last on its branch, and more XP away than the first week pays (about 250)
const wayTo = (id: string): number => { const s = must(skillRow(id), id); return s.cost + (s.needs.length ? Math.min(...s.needs.map(wayTo)) : 0); };
assert.ok(SKILLS.every(s => !s.needs.includes(TWIN_RUNES)), 'nothing waits for Twin runes');
assert.equal(wayTo(TWIN_RUNES), 11);
assert.ok(levelStart(1 + wayTo(TWIN_RUNES)) > 300, 'not in the first week');

// ---- levels: a short first one, then 25 XP and 30 from there on, up to the level where every skill has been paid for
assert.deepEqual([levelOf(0), levelOf(levelCost(1) - 1), levelOf(levelCost(1)), levelOf(levelCost(1) + levelCost(2))], [1, 1, 2, 3]);
assert.deepEqual([1, 2, 3, 4, 20].map(levelCost), [12, 25, 30, 30, 30]);
assert.equal(MAX_LEVEL, SKILLS.reduce((n, s) => n + s.cost, 0) + 1);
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
assert.deepEqual(refusals(play(w, 'learn green-thumb')), ['learn:points']);
// XP paid out levels him up once, says how many points he has, and a grant that crosses two levels says the last
let events: GameEvent[] = [];
grant(w, events, { xp: levelCost(1) - 1 });
assert.equal(eventsOf(events, 'level-up').length, 0);
grant(w, events, { xp: 1 });
assert.deepEqual(eventsOf(events, 'level-up'), [{ type: 'level-up', level: 2, points: 1 }]);
events = [];
grant(w, events, { xp: levelCost(2) + levelCost(3) });
assert.deepEqual(eventsOf(events, 'level-up'), [{ type: 'level-up', level: 4, points: 3 }]);

// the first of each branch is open: the rest wait for one above them
for (const s of SKILLS) assert.equal(learnBlock(w, s.id), s.needs.length ? 'locked' : null, s.id);
assert.deepEqual(refusals(play(w, `learn ${TWIN_RUNES}; learn nothing`)), ['learn:locked', 'learn:unknown']);
events = play(w, 'learn green-thumb');
assert.deepEqual(eventsOf(events, 'skill-learned'), [{ type: 'skill-learned', skill: 'green-thumb', points: 2 }]);
assert.deepEqual(refusals(play(w, 'learn green-thumb')), ['learn:done']);
// a branch goes in order: its second skill waits for its first
assert.deepEqual(refusals(play(w, 'learn nimble')), ['learn:locked']);
assert.deepEqual(learned(play(w, 'learn sturdy')), ['sturdy']);
assert.equal(skillPoints(w.progress), 1);
// a skill for two points waits until he has both
assert.deepEqual(refusals(play(w, 'learn nimble')), ['learn:points']);
grant(w, [], { xp: levelCost(4) });
assert.deepEqual(eventsOf(play(w, 'learn nimble'), 'skill-learned'), [{ type: 'skill-learned', skill: 'nimble', points: 0 }]);
assert.equal(w.progress.spent, 4);
// the way down Magic ends at Twin runes, which is the second rune slot
{
  const x = newGame();
  play(x, 'wait 90');
  x.progress.xp = levelStart(1 + wayTo(TWIN_RUNES));
  assert.deepEqual(learned(play(x, 'learn quick-casting; learn deep-well; learn fresh-spring; learn free-magic')).length, 4);
  assert.deepEqual([skillPoints(x.progress), runeSlots(x)], [3, 1]);
  assert.deepEqual(learned(play(x, `learn ${TWIN_RUNES}`)), [TWIN_RUNES]);
  assert.deepEqual([skillPoints(x.progress), runeSlots(x)], [0, MAX_RUNES]);
}
// one side of a branch is enough to reach its foot, and the other side stays shut to that side
{
  const x = newWorld(3);
  x.progress.xp = levelStart(MAX_LEVEL);
  assert.deepEqual(learned(play(x, 'learn sturdy; learn nimble; learn power')), ['sturdy', 'nimble', 'power']);
  assert.deepEqual([learnBlock(x, 'keen-eye'), learnBlock(x, 'thick-cloak'), learnBlock(x, 'second-breath')], ['locked', null, null]);
}

// ---- what each skill does
const withSkills = (...ids: string[]): World => {
  const x = newWorld(3);
  x.progress.xp = levelStart(MAX_LEVEL);
  play(x, 'calm');
  for (const id of ids) assert.deepEqual(learned(play(x, `learn ${id}`)), [id], `learns ${id}`);
  return x;
};
const all = withSkills(...SKILLS.map(s => s.id).filter(id => id !== TWIN_RUNES));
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
assert.equal(skillPoints(all.progress), must(skillRow(TWIN_RUNES), 'Twin runes').cost, 'the top level pays for every skill: a plain world had Twin runes free, so its points are left');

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

// Keen eye adds to a hit of the element a monster is weak to, and to no other
const keen = withSkills('sturdy', 'thick-cloak', 'keen-eye');
const blow = (x: World, tag: 'fire' | 'force'): number => {
  const area = x.mage.area, foe = spawnMonster(x, area, 'bramble-imp', 'test-imp', x.mage.x + 40, x.mage.y), out: GameEvent[] = [];
  foe.hp = foe.maxHp = 999;
  landEffect(x, out, { tag, damage: 20, react: false }, { id: x.mage.id, team: x.mage.team }, { kind: 'actor', id: foe.id }, foe.x, foe.y);
  removeMonsters(x, area, () => true);
  return must(eventsOf(out, 'actor-hurt')[0], 'the imp was hurt').amount;
};
assert.equal(blow(keen, 'fire'), blow(plain, 'fire') * 1.25);
assert.equal(blow(keen, 'force'), blow(plain, 'force'));

// Thick cloak takes a fifth off a blow at him, and Second breath gets him up from a knockout, once a day
const strike = (x: World, damage: number): GameEvent[] => {
  const out: GameEvent[] = [];
  x.mage.invuln = 0;
  landEffect(x, out, { tag: 'force', damage }, { id: 'test-imp', team: 'wild' }, { kind: 'actor', id: x.mage.id }, x.mage.x, x.mage.y);
  return out;
};
assert.deepEqual([keen, plain].map(x => must(eventsOf(strike(x, 20), 'actor-hurt')[0], 'a blow').amount), [16, 20]);
const phoenix = withSkills('sturdy', 'nimble', 'power', 'second-breath');
let knocked = strike(phoenix, 9999);
assert.deepEqual([eventsOf(knocked, 'second-breath').length, eventsOf(knocked, 'actor-died').length], [1, 0]);
assert.equal(phoenix.mage.hp, Math.round(phoenix.mage.maxHp * 0.4));
assert.equal(phoenix.mage.invuln, BREATH_SAFE, 'nothing hurts him for a moment');
knocked = strike(phoenix, 9999);
assert.deepEqual([eventsOf(knocked, 'second-breath').length, eventsOf(knocked, 'actor-died').length], [0, 1], 'only once a day');
phoenix.time.day++;
phoenix.mage.hp = 10;
assert.equal(eventsOf(strike(phoenix, 9999), 'second-breath').length, 1, 'and again the next day');
assert.equal(eventsOf(strike(plain, 9999), 'actor-died').length, 1);

// Free magic: every fifth spell from when he learned it costs nothing, and casts even with no mana left
const free = withSkills('quick-casting', 'deep-well', 'fresh-spring', 'free-magic');
const costs: number[] = [];
for (let i = 0; i < 10; i++) {
  play(free, `mana ${i % 5 === 4 ? 0 : 60}; face e; wait 1`);
  const before = free.mage.mana;
  assert.equal(eventsOf(play(free, `${i ? '' : 'rune 1; '}cast`), 'cast-start').length, 1, `cast ${i + 1}`);
  costs.push(before - free.mage.mana);
  play(free, 'wait 60');
}
assert.deepEqual(costs.map(n => n > 0), [true, true, true, true, false, true, true, true, true, false]);
// Fresh spring: mana comes back a third faster
const regained = (x: World): number => { play(x, 'mana 0; wait 720'); return x.mage.mana; };
const faster = regained(free) / regained(newWorld(3));
assert.ok(faster > 1.25 && faster < 1.4, `mana comes back ${faster} times as fast`);
// Walking words: he covers more ground while he casts
const strolled = (x: World): number => { play(x, 'mana 60; face e; rune 1'); const from = x.mage.x; stepWorld(x, { ...IDLE, x: 1, cast: true }); for (let i = 0; i < 15; i++) stepWorld(x, { ...IDLE, x: 1 }); return x.mage.x - from; };
const words = withSkills('quick-casting', 'thrift', 'walking-words');
assert.ok(strolled(words) > strolled(withSkills('quick-casting', 'thrift')) * 1.5);

// the town: rocks drop one more, the store pays a quarter more, and friendship grows half again as fast but falls no faster
assert.deepEqual([skillMore(all, 'rocks'), sellPrice(all, 8), sellPrice(none, 8)], [1, 10, 8]);
const befriend = (x: World, points: number): number => {
  const who = must(x.villagers.byId.maren, 'Maren'), was = who.friendship;
  addFriendship(x, [], 'maren', points);
  return who.friendship - was;
};
assert.deepEqual([befriend(all, 10), befriend(none, 10), befriend(all, -4)], [15, 10, -4]);

// ---- a save keeps the skills and the points spent; an older save with the second slot keeps it as Twin runes
const loaded = must(loadSave(saveText(w)), 'a save');
assert.deepEqual([loaded.progress.skills, loaded.progress.spent, runeSlots(loaded)], [['green-thumb', 'sturdy', 'nimble'], 4, 1]);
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
book.update({ ...NO_UI, confirm: true }); // the first skill on the left is chosen as it opens
assert.deepEqual(asked, [{ kind: 'learn', skill: 'quick-casting' }]);
assert.equal(w.progress.skills.length, 0, 'the page changes nothing by itself');
// the arrows go down a branch and across its pairs, and left from the edge turns back to the spells
const walk = (...keys: Array<'up' | 'down' | 'left' | 'right'>): string => { for (const k of keys) book.update({ ...NO_UI, [k]: true }); return book.chosen; };
assert.equal(walk('right'), 'sturdy');
assert.equal(walk('up'), 'sturdy');
assert.equal(walk('down'), 'nimble');
assert.equal(walk('right'), 'thick-cloak');
assert.equal(walk('right'), 'woodcraft');
assert.equal(walk('left', 'down'), 'keen-eye');
assert.equal(walk('down'), 'second-breath');
assert.equal(walk('down', 'left'), 'free-magic');
assert.equal(walk('down'), TWIN_RUNES);
assert.equal(walk('up', 'up', 'up', 'up'), 'quick-casting');
walk('left');
assert.equal(book.page, 'spells');
// a tap picks a skill, and a tap on the X shuts the book
book.update({ ...NO_UI, right: true });
const spot = book.node(must(skillRow('haggler'), 'Haggler'));
book.update({ ...NO_UI, tap: { x: spot.x + 5, y: spot.y + 5 } });
assert.equal(book.chosen, 'haggler');
assert.equal(book.update({ ...NO_UI, cancel: true }), 'close');
// no tile lies over another
const tiles = SKILLS.map(sk => book.node(sk));
tiles.forEach((p, i) => { for (const q of tiles.slice(i + 1)) assert.ok(p.x + p.w <= q.x || q.x + q.w <= p.x || p.y + p.h <= q.y || q.y + q.h <= p.y, 'tiles stand apart'); });
console.log('skills: ok');
