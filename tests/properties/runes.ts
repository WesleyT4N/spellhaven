// Runes, mana, what the mage learns, and the use hint.
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { canStand, exitAt } from '../../src/game/area';
import { areaOf } from '../../src/game/areas';
import { areaIn, stateHere, stateIn } from '../../src/game/here';
import { RUNES } from '../../src/game/data/runes';
import { SKILLS, TWIN_RUNES } from '../../src/game/data/skills';
import { skillRow } from '../../src/game/skills';
import { MAX_RUNES, spellFor, spellRow } from '../../src/game/data/spells';
import { eventsOf, type GameEvent } from '../../src/game/events';
import { IDLE } from '../../src/game/intent';
import { liveSteps } from '../../src/game/hitFeel';
import { MANA_REGEN_STEPS } from '../../src/game/mage';
import { grant, levelOf, skillPoints, unlocked } from '../../src/game/progress';
import { DISCOVERY_XP, SHAPE_XP, FIZZLE_MANA, runeKnown, runeSlots } from '../../src/game/runes';
import { newGame, newWorld, stepWorld, type World } from '../../src/game/world';
import { useHint } from '../../src/game/useHint';
import { must } from '../../src/must';
import { jsonCopy } from '../helpers/json';
import { check, dir, playAll, seed, session } from './kit';

/** A session that starts with one rune slot on some seeds, as a new game does. */
const headStart = (w: World, s: number): void => { if (s % 2) w.progress.skills = w.progress.skills.filter(u => u !== TWIN_RUNES); };

check('clear drops the runes and the shape pressed and touches nothing else, and a cast after it has nothing to cast', fc.tuple(seed, session), ([s, steps]) => {
  const w = newWorld(s);
  headStart(w, s);
  playAll(w, steps);
  const live = liveSteps(w);
  const plain = jsonCopy(w);
  const events = stepWorld(w, { ...IDLE, clear: true });
  const plainEvents = stepWorld(plain, { ...IDLE });
  fc.pre(liveSteps(w) === live + 1); // (a hit pause keeps the press for later)
  fc.pre(eventsOf(plainEvents, 'cast-start').length === 0); // (a cast held back until now would start from the runes clear drops)
  assert.deepEqual([w.spells.combo, w.spells.shape], [[], null]);
  assert.equal(eventsOf(events, 'combo-cleared').length, Number(plain.spells.combo.length > 0 || plain.spells.shape !== null));
  // but for the runes and the shape, it is the game that an idle step would have left
  const rest = (v: World): World => ({ ...v, spells: { ...v.spells, combo: [], shape: null, spent: false, reshaped: false } });
  assert.deepEqual(rest(w), rest(plain));
  const next = stepWorld(w, { ...IDLE, cast: true });
  if (liveSteps(w) === live + 2 && w.mage.hp > 0 && w.bag.bar[w.bag.held] === 'staff' && eventsOf(next, 'cast-start').length + eventsOf(next, 'spell-fizzled').length)
    assert.deepEqual(eventsOf(next, 'spell-fizzled').map(e => e.reason), ['empty']);
});

const hintsSeen: Record<string, number> = {};
check('what the use hint promises is what the interact key does: it talks, picks or takes exactly when the hint says so',
  fc.tuple(seed, fc.constantFrom('town', 'forest', 'beach'), fc.nat(), fc.integer({ min: -34, max: 34 }), fc.integer({ min: -34, max: 34 }), dir, fc.integer({ min: 0, max: 600 })), ([s, areaId, pick, dx, dy, d, wait]) => {
    const w = newWorld(s);
    playAll(w, Array.from({ length: wait }, () => ({ ...IDLE })));
    const area = areaOf(areaId);
    // stand somewhere near a villager, a monster or something usable, so the hint has something to say about
    const things = [...stateIn(w, areaId).actors, ...area.props.filter(t => t.use)];
    const near = must(things[pick % things.length], 'things[pick % things.length]');
    const x = near.x + dx, y = near.y + dy;
    w.mage.area = areaId;
    fc.pre(canStand(areaIn(w, areaId), x, y, w.mage.feet, stateIn(w, areaId).actors));
    fc.pre(!exitAt(area, x, y));
    w.mage.x = x; w.mage.y = y; w.mage.dir = d; w.mage.vx = w.mage.vy = 0;
    const hint = useHint(w);
    const was = JSON.stringify(stateHere(w).actors.map(a => [a.id, a.x, a.y]));
    const live = liveSteps(w);
    const events = stepWorld(w, { ...IDLE, interact: true });
    // (somebody walking through the edge of his reach during the step could change the answer: not this property)
    fc.pre(liveSteps(w) === live + 1 && was === JSON.stringify(stateHere(w).actors.map(a => [a.id, a.x, a.y])) && w.mage.x === x && w.mage.y === y);
    if (process.env.FC_TIMES) hintsSeen[hint ?? 'none'] = (hintsSeen[hint ?? 'none'] ?? 0) + 1;
    assert.equal(eventsOf(events, 'talk').length > 0, hint === 'talk', `talk, hint ${hint}`);
    assert.equal(eventsOf(events, 'gathered').length > 0, hint === 'gather', `gather, hint ${hint}`);
    assert.equal(eventsOf(events, 'defense-lifted').length > 0, hint === 'lift', `lift, hint ${hint}`);
    const used = eventsOf(events, 'interact').filter(e => e.target.kind === 'prop' && ['bed', 'board', 'store', 'bench', 'orders'].includes(e.use));
    assert.equal(used.length > 0, hint !== null && !['talk', 'gather', 'lift'].includes(hint), `use, hint ${hint}`);
  });

if (process.env.FC_TIMES) console.log('use hints tried', hintsSeen);
check('mana only goes where the rules say: a cast costs its spell, a fizzle a little, food and potions give it back, and it trickles back one point at a time', fc.tuple(seed, session), ([s, steps]) => {
  const w = newWorld(s);
  headStart(w, s);
  let since = MANA_REGEN_STEPS;
  for (const i of steps) {
    const before = w.mage.mana, wasCasting = w.mage.state === 'cast';
    const events = stepWorld(w, i);
    const starts = eventsOf(events, 'cast-start'), fizzles = eventsOf(events, 'spell-fizzled');
    let spent = 0;
    for (const e of starts) { spent += spellRow(e.spell).mana; assert.ok(before >= spellRow(e.spell).mana, 'a cast never starts on too little mana'); }
    for (const e of fizzles) {
      assert.equal(starts.length, 0, 'a fizzle is not a cast');
      if (e.reason === 'unknown') { spent += Math.min(FIZZLE_MANA, before); assert.equal(spellFor(e.combo), undefined); }
      if (e.reason === 'mana') assert.ok(before < must(spellFor(e.combo, w.spells.shape ?? undefined), 'the spell of the runes and the shape').mana);
      if (e.reason === 'empty') assert.equal(e.combo.length, 0);
    }
    const restored = eventsOf(events, 'mana-restored').reduce((n, e) => n + e.amount, 0);
    // what is left over is the trickle: a point at most, never during a cast, never sooner than MANA_REGEN_STEPS after the last
    const trickle = w.mage.mana - (before - spent + restored);
    assert.ok(trickle === 0 || trickle === 1, `mana moved by ${w.mage.mana - before} with ${spent} spent and ${restored} restored`);
    since++;
    if (trickle) {
      assert.ok(!wasCasting, 'no mana comes back during a cast');
      assert.ok(since >= MANA_REGEN_STEPS, `two points of mana came back ${since} steps apart`);
      since = 0;
    }
    assert.ok(Number.isInteger(w.mage.mana) && w.mage.mana >= 0 && w.mage.mana <= w.mage.maxMana);
  }
});

check('what the mage learns is kept: each spell is discovered once, pays once, and a locked rune is never pressed', fc.tuple(seed, session), ([s, steps]) => {
  const w = newWorld(s);
  headStart(w, s);
  const xp0 = w.progress.xp, slots0 = runeSlots(w);
  const found: string[] = [];
  let requestXp = 0;
  for (const i of steps) {
    for (const e of stepWorld(w, i)) {
      if (e.type === 'spell-discovered') { assert.ok(!found.includes(e.spell)); found.push(e.spell); }
      // a spell cast in the right place can finish a request (Steam on Wick's lantern), which pays XP too
      if (e.type === 'request-done') requestXp += e.reward.xp ?? 0;
      if (e.type === 'spell-cast') assert.ok(w.spells.known.includes(e.spell), 'a spell that has gone off is in the grimoire');
      if (e.type === 'rune-pressed') {
        assert.ok(runeKnown(w, must(RUNES.find(r => r.id === e.rune), 'RUNES.find(r => r.id === e.rune)')));
        assert.deepEqual(e.combo, w.spells.combo);
        assert.equal(e.combo[e.combo.length - 1], e.rune);
      }
      if (e.type === 'cast-start') assert.equal(spellFor(w.spells.combo, w.spells.shape ?? undefined)?.id, e.spell, 'the cast is the spell the runes and the shape make');
    }
  }
  assert.deepEqual(w.spells.known, found);
  // the first cast of a set of runes pays more than its first cast in another shape
  const mixes = new Set(found.map(id => spellRow(id).runes.join())).size;
  assert.equal(w.progress.xp, xp0 + mixes * DISCOVERY_XP + (found.length - mixes) * SHAPE_XP + requestXp);
  // a rune with an XP total is unlocked exactly when the total has been reached (checked at the start of a step)
  playAll(w, [IDLE]);
  for (const r of RUNES) if (r.unlock && r.unlockXp !== undefined) assert.equal(unlocked(w, r.unlock), w.progress.xp >= r.unlockXp);
  // XP alone opens no rune slot: that takes a skill (tests/skills.ts), and nothing here learns one
  assert.equal(runeSlots(w), slots0);
});

check('the skill tree keeps its books: a point per level, each skill learned once and paid in full, after one that opens it, and a level-up only when the level rises',
  fc.tuple(seed, fc.array(fc.oneof(fc.integer({ min: 0, max: 60 }), fc.constantFrom(...SKILLS.map(sk => sk.id), 'nothing')), { maxLength: 40 })), ([s, ops]) => {
    const w = newGame(s);
    playAll(w, Array.from({ length: 90 }, () => IDLE)); // he walks in first
    const maxHp = w.mage.maxHp, maxMana = w.mage.maxMana;
    for (const op of ops) {
      const before = levelOf(w.progress.xp), had = [...w.progress.skills];
      const events: GameEvent[] = [];
      if (typeof op === 'number') grant(w, events, { xp: op });
      else events.push(...stepWorld(w, { ...IDLE, act: { kind: 'learn', skill: op } }));
      const after = levelOf(w.progress.xp);
      assert.equal(eventsOf(events, 'level-up').length, after > before ? 1 : 0);
      for (const e of eventsOf(events, 'skill-learned')) {
        assert.ok(!had.includes(e.skill), 'a skill is learned once');
        const row = must(skillRow(e.skill), 'a skill in the table');
        assert.ok(!row.needs.length || row.needs.some(id => had.includes(id)), 'after a skill that opens it');
      }
      assert.equal(new Set(w.progress.skills).size, w.progress.skills.length);
      assert.equal(w.progress.spent, w.progress.skills.reduce((n, id) => n + (skillRow(id)?.cost ?? 0), 0), 'a new game pays every skill in full');
      assert.ok(w.progress.spent <= levelOf(w.progress.xp) - 1 && skillPoints(w.progress) >= 0);
      assert.equal(skillPoints(w.progress), levelOf(w.progress.xp) - 1 - w.progress.spent);
    }
    const sum = (key: 'maxHp' | 'maxMana'): number => w.progress.skills.reduce((n, id) => n + (skillRow(id)?.effect[key] ?? 0), 0);
    assert.deepEqual([w.mage.maxHp, w.mage.maxMana], [maxHp + sum('maxHp'), maxMana + sum('maxMana')]);
    assert.equal(runeSlots(w), w.progress.skills.includes(TWIN_RUNES) ? MAX_RUNES : 1);
  });

const runeIndex = fc.integer({ min: 0, max: RUNES.length - 1 });
check('the order the runes are pressed in never matters', fc.tuple(seed, runeIndex, runeIndex, dir), ([s, a, b, d]) => {
  const run = (first: number, second: number): { events: GameEvent[]; w: World } => {
    const w = newWorld(s);
    w.progress.xp = 999;
    w.mage.dir = d;
    const events = playAll(w, [IDLE, { ...IDLE, rune: first }, { ...IDLE, rune: second }, { ...IDLE, cast: true }, ...Array.from({ length: 200 }, () => IDLE)]);
    return { events: events.filter(e => e.type !== 'rune-pressed' && e.type !== 'spell-fizzled'), w };
  };
  const ab = run(a, b), ba = run(b, a);
  assert.deepEqual(ab.events, ba.events);
  ab.w.spells.combo.sort(); ba.w.spells.combo.sort();
  assert.deepEqual(ab.w, ba.w);
  // and it is the spell the table gives for the pair, or a fizzle if the pair means nothing
  const row = spellFor([must(RUNES[a], 'RUNES[a]').id, must(RUNES[b], 'RUNES[b]').id]);
  assert.deepEqual(eventsOf(ab.events, 'spell-cast').map(e => e.spell), row ? [row.id] : []);
});
