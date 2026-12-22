// The first week as a sensible player would play it, for the bot (bot.ts): the arrival, the board and the
// villagers' requests each day, trips to the forest, the bench, the defenses and the night. It follows what the
// game points at (the story's beat, the open requests) and keeps books on the way. `npm run week` prints them.
// Two players: a prepared one who brews, crafts and sets defenses, and a lazy one who only shows up for the night.
import { builtArea } from '../game/here';
import { BATHE_USE, patchOf, stonesWait } from '../game/areas/grown';
import { HOMES, NEWCOMERS, WILDS, type Element } from '../game/data/growth';
import { boonOn } from '../game/boons';
import { layBlock, travellersAsk, wants } from '../game/growth';
import { propStateOf } from '../game/states';
import { alive, vecOf, type Dir } from '../game/actors';
import { areaOf } from '../game/areas';
import { countItem } from '../game/bag';
import { recipeRow } from '../game/data/recipes';
import { GATES } from '../game/data/waves';
import { isBoss } from '../game/data/monsters';
import { shelled } from '../game/effects';
import { wardRow } from '../game/data/wards';
import { canBrew } from '../game/alchemy';
import { DEFENSE, INN_DOOR, innHealth, nightOn, placeSpot } from '../game/defense';
import type { GameEvent } from '../game/events';
import { ripe } from '../game/gather';
import { skillPoints, unlocked } from '../game/progress';
import { boardRequests, handIn, leaves, openRequests } from '../game/requests';
import { REQUESTS, type RequestRow } from '../game/data/requests';
import { VILLAGERS } from '../game/data/villagers';
import { hearts } from '../game/villagers';
import { storeOpen } from '../game/store';
import { felled } from '../game/timber';
import { EVENING_START } from '../game/calendar';
import { UPGRADES } from '../game/data/upgrades';
import { hasUpgrade, orderBlock, ordersOpen } from '../game/upgrades';
import { TWIN_RUNES } from '../game/data/skills';
import { hasSkill } from '../game/skills';
import { Bot, type Shot, type Tally } from './bot';
import { must } from '../must';

export interface DayReport {
  day: number; ended: number; reason: string; gold: number; goldGained: number; xp: number;
  lowHp: number; lowMana: number; hurt: number; casts: number; kills: number; requests: string[]; notes: string[];
}
export interface WeekReport {
  days: DayReport[]; done: string[]; missed: string[]; spells: number; hearts: number; tally: Tally;
  /** The last defense night played, and every night in order (day 4's small one, then day 7's). */
  night: NightReport | null;
  nights: NightReport[];
}
export interface NightReport { day: number; result: 'won' | 'lost'; innHp: number; innMax: number; killed: number; placed: number; hurt: number; downs: number }
export interface WeekOptions {
  /** A player who sets no defenses, brews nothing and buys no food. */
  lazy?: boolean;
  /** Called with every step's events, for a closer look at a run. */
  watch?: (events: GameEvent[]) => void;
  /** Stop after this day (for looking at one part of the week). */
  lastDay?: number;
}

const FIRE = ['fire'], BIG_FIRE = ['fire', 'fire'], WATER = ['water'], EARTH = ['earth'], HEAL = ['water', 'earth'];
/** What he throws in a fight: every element as a bolt, single and doubled, so that each monster gets the one it is weak to. */
const SHOTS: Shot[] = [BIG_FIRE, FIRE, ...['water', 'earth', 'wind'].flatMap(r => [{ runes: [r, r], shape: 'bolt' as const }, { runes: [r], shape: 'bolt' as const }])];
const WIND = ['wind'];
type Point = { x: number; y: number };
const dist = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);

/** The order the bot spends skill points in (data/skills.ts). */
const LEARN_ORDER = [TWIN_RUNES, 'sturdy', 'quick-casting', 'green-thumb', 'nimble', 'thrift', 'woodcraft', 'power', 'deep-well', 'good-neighbour'];

export function playWeek(bot: Bot, opts: WeekOptions = {}): WeekReport {
  const w = bot.world, m = bot.mage;
  const report: WeekReport = { days: [], done: [], missed: [], spells: 0, hearts: 0, tally: bot.tally, night: null, nights: [] };
  let today: DayReport = fresh(1), before = { ...bot.tally }, placed = 0, nightHurt = 0, nightDowns = 0;
  function fresh(day: number): DayReport {
    return { day, ended: 0, reason: 'unfinished', gold: 0, goldGained: 0, xp: 0, lowHp: m.maxHp, lowMana: m.maxMana, hurt: 0, casts: 0, kills: 0, requests: [], notes: [] };
  }
  const note = (text: string): void => { today.notes.push(text); bot.note(text); };

  bot.onEvents = (events: GameEvent[]): void => {
    opts.watch?.(events);
    today.lowHp = Math.min(today.lowHp, m.hp); today.lowMana = Math.min(today.lowMana, m.mana);
    for (const e of events) {
      if (e.type === 'request-done') { today.requests.push(e.request); report.done.push(e.request); bot.note(`request done: ${e.request}`); }
      else if (e.type === 'request-failed') { today.requests.push(`${e.request} (${e.reason})`); report.missed.push(e.request); bot.note(`request ${e.reason}: ${e.request}`); }
      else if (e.type === 'defense-placed') placed++;
      else if (e.type === 'night-started') { nightHurt = bot.tally.hurt; nightDowns = bot.tally.downs; bot.note('the night begins'); }
      else if (e.type === 'wave-started') bot.note(`wave ${e.wave} (inn ${innHealth(w)?.hp})`);
      else if (e.type === 'night-ended') {
        report.night = { day: e.day, result: e.result, innHp: e.innHp, innMax: DEFENSE.innHp, killed: e.killed, placed, hurt: bot.tally.hurt - nightHurt, downs: bot.tally.downs - nightDowns };
        report.nights.push(report.night);
        bot.note(`night ${e.result}: inn ${e.innHp}, killed ${e.killed}`);
      } else if (e.type === 'day-ended') {
        const t = bot.tally;
        Object.assign(today, { ended: e.minutes, reason: e.reason, gold: w.progress.gold, goldGained: e.gold, xp: w.progress.xp, hurt: t.hurt - before.hurt, casts: t.casts - before.casts, kills: t.kills - before.kills });
        report.days.push(today);
        today = fresh(e.day + 1); before = { ...t };
      } else if (e.type === 'mage-down') bot.note('knocked out');
    }
  };

  // --- things a day is made of ------------------------------------------------------------------------------

  /** Do one thing; if the bot cannot, write down which and go on with the day. */
  const attempt = (what: string, run: () => boolean | void): boolean => { const ok = run() !== false; if (!ok) note(`could not ${what}`); return ok; };
  const have = (item: string): number => countItem(w.bag, item);
  const open = (id: string): boolean => w.requests.byId[id]?.status === 'open';

  function sleep(): void {
    if (!bot.travel('tower')) { note('could not get home'); return; }
    const bed = must(areaOf('tower').props.find(p => p.id === 'bed'), 'the bed');
    bot.walk(p => Math.abs(p.x - bed.x) < 40 && p.y > bed.y && p.y - bed.y < 24);
    for (let i = 0; i < 30; i++) bot.step({ sleep: true });
    note('the bed would not have him');
  }
  function follow(id: string, beat: string): void {
    for (let n = 0; n < 60 && w.story.beat === beat; n++) {
      const a = bot.villager(id);
      if (!a) return;
      if (dist(m, a) > 44) bot.walk(p => dist(p, a) <= 36 && dist(p, a) >= 14, { moving: true, maxSteps: 150 });
      else bot.wait(30, () => w.story.beat !== beat);
    }
  }
  function takeBoard(): void {
    if (!boardRequests(w).some(r => !must(w.requests.byId[r.id], `request ${r.id}`).taken)) return;
    if (!bot.use('town', 'board')) { note('could not reach the board'); return; }
    for (const r of boardRequests(w)) if (!must(w.requests.byId[r.id], `request ${r.id}`).taken) bot.step({ take: r.id });
  }
  function atStore(run: () => void): void {
    if (!storeOpen(w)) return;
    if (bot.use('town', 'stall')) run(); else note('could not reach the store');
  }
  const buy = (item: string, n: number): void => { for (let i = 0; i < n; i++) if (!bot.act({ kind: 'buy', item })) return; };
  function atBench(run: () => void): void { if (bot.use('tower', 'bench')) run(); else note('could not reach the bench'); }
  function brew(recipe: string): void {
    const row = must(recipeRow(recipe), `the recipe ${recipe}`);
    if (!canBrew(w) || w.tower.brew || row.ingredients.some(i => have(i.item) < i.count)) return;
    atBench(() => { if (bot.act({ kind: 'brew', recipe })) bot.note(`brewing ${recipe}`); });
  }
  const collect = (): void => { if (w.tower.brew?.ready) bot.use('tower', 'bench'); };

  /** A trip round the forest: pick what is ripe, fight what comes near. `deep` goes on to the far clearing. */
  function forest(deep: boolean, until: number): void {
    if (!bot.travel('forest')) { note('could not reach the forest'); return; }
    const area = areaOf('forest');
    const skip = new Set<string>();
    const spots = (): typeof area.props => area.props.filter(p => p.plant && !skip.has(p.id) && ripe(w, 'forest', p) && (deep || p.x < 900)).sort((a, b) => dist(m, a) - dist(m, b));
    for (let n = 0; n < 40 && w.time.minutes < until; n++) {
      if (bot.foes().some(f => dist(m, f) < 190)) { bot.fight(SHOTS, { reach: 230 }); if (m.hp < 45) { const food = ['stew', 'turnip', 'bread'].find(i => have(i) > 0); if (food) bot.eat(food); } continue; }
      const next = spots()[0];
      if (!next) break;
      if (!bot.use('forest', next.id) && !bot.foes().some(f => dist(m, f) < 190)) { note(`could not pick ${next.id}`); skip.add(next.id); }
    }
    // a spot he could not get at can leave him back on the road to town
    if (deep && !bot.travel('forest')) return;
    if (deep) {
      // the far clearing's monsters: thorns, ore and redcaps come off them
      for (let n = 0; n < 6 && w.time.minutes < until; n++) {
        const f = bot.foes().sort((a, b) => dist(m, a) - dist(m, b))[0];
        if (!f || m.hp < 40) break;
        bot.rest(60, 1800);
        bot.walk(p => dist(p, f) <= 170, { moving: true, maxSteps: 2400 });
        bot.fight(SHOTS, { reach: 230 });
      }
    }
  }

  /** Cut trees by the forest path with the wind until he carries `want` wood (the barrier dome is built of it). Nothing happens before the wind rune wakes. */
  function chop(want: number, until: number): void {
    if (have('wood') >= want || !bot.canCast(WIND) || !bot.travel('forest')) return;
    const area = areaOf('forest');
    const skip = new Set<string>();
    for (let n = 0; n < 6 && have('wood') < want && w.time.minutes < until; n++) {
      if (bot.foes().some(f => dist(m, f) < 190)) { bot.fight(SHOTS, { reach: 230 }); continue; }
      const tree = area.props.filter(p => p.tree && !skip.has(p.id) && !felled(w, 'forest', p) && p.x < 900).sort((a, b) => dist(m, a) - dist(m, b))[0];
      if (!tree) break;
      for (let cut = 0; cut < 4 && !felled(w, 'forest', tree); cut++) {
        bot.rest(12, 600);
        if (!bot.castAt('forest', tree, WIND, 30)) { skip.add(tree.id); break; }
      }
      if (felled(w, 'forest', tree)) { bot.note(`felled ${tree.id}`); bot.collect(); } else if (!skip.has(tree.id)) { note(`could not fell ${tree.id}`); skip.add(tree.id); }
    }
  }

  /** Make as many of a defense as the bag allows, up to `most`. */
  function make(ward: string, most: number): number {
    let n = 0;
    while (n < most && bot.act({ kind: 'make', ward })) n++;
    return n;
  }
  /** Set a defense down on clear ground near a point of the town. */
  function place(ward: string, near: Point): boolean {
    const row = must(wardRow(ward), `the ward ${ward}`);
    if (have(ward) < 1 || !bot.travel('town')) return false;
    const ways: Dir[] = ['north', 'south', 'east', 'west'];
    for (let ring = 0; ring <= 3; ring++) for (let i = 0; i < (ring ? 8 : 1); i++) {
      const a = i * Math.PI / 4, spot = { x: Math.round((near.x + Math.cos(a) * ring * 40) / 8) * 8, y: Math.round((near.y + Math.sin(a) * ring * 40) / 8) * 8 };
      if (!bot.walk(p => dist(p, spot) <= 8, { maxSteps: 2400 })) continue;
      for (const way of ways) {
        const v = vecOf(way);
        bot.face({ x: m.x + v.x * 40, y: m.y + v.y * 40 });
        if (!placeSpot(w, row).ok) continue;
        if (!bot.hold(ward)) return false;
        const events = bot.step({ cast: true });
        if (events.some(e => e.type === 'defense-placed')) { bot.note(`set a ${ward} near ${Math.round(near.x)},${Math.round(near.y)}`); return true; }
      }
    }
    return false;
  }

  /** Hand Isolde her thorns if he has them; with `shop`, buy the last one or two first. */
  function thorns(shop: boolean): void {
    if (!open('isolde-thorns')) return;
    const short = 3 - have('thorn');
    if (short > 0 && short <= 2 && shop) atStore(() => buy('thorn', short));
    if (have('thorn') >= 3) attempt('hand Isolde the thorns', () => !!bot.talk('isolde'));
  }
  /** Set down whatever defenses are in the bag: one by each gate, which is also what Old Fen asks for, and the rest along the two roads in. */
  function setDefenses(): void {
    const east = must(GATES.east, 'the east gate'), south = must(GATES.south, 'the south gate');
    const spots: Point[] = [{ x: east.x - 150, y: east.y }, { x: south.x, y: south.y - 150 }, { x: east.x - 400, y: east.y }, { x: south.x, y: south.y - 320 }, { x: INN_DOOR.x + 130, y: INN_DOOR.y + 60 }, { x: INN_DOOR.x - 60, y: INN_DOOR.y + 110 }];
    for (const spot of spots) {
      const ward = ['trap', 'ward', 'barrier'].find(id => have(id) > 0);
      if (!ward) break;
      attempt(`set a ${ward}`, () => place(ward, spot));
    }
  }
  /** A defense day's evening and night: wait by the inn, then fight whoever is nearest its door. */
  function night(): void {
    bot.goTo('town', { x: INN_DOOR.x + 40, y: INN_DOOR.y + 70 }, 24);
    while (!nightOn(w)) bot.step();
    for (let n = 0; n < 60000 && nightOn(w); n++) {
      // the night's own monsters, and any other that has come for him
      const foes = bot.foes().filter(f => f.id.startsWith('night:') || dist(m, f) < 90).sort((a, b) => dist(INN_DOOR, a) - dist(INN_DOOR, b));
      if (!foes.length || !alive(m)) {
        // between waves: back to the door, a bite if he needs one
        if (alive(m) && dist(m, INN_DOOR) > 110) { const p = bot.path(q => dist(q, INN_DOOR) <= 90), to = p?.[1] ?? p?.[0]; bot.step(to ? { x: Math.sign(to.x - m.x), y: Math.sign(to.y - m.y) } : {}); }
        else if (alive(m) && m.hp <= 60 && (m.state === 'idle' || m.state === 'walk')) { const food = ['potion-red', 'stew', 'pie', 'bread', 'turnip'].find(i => have(i) > 0); if (food) bot.act({ kind: 'use', item: food }); else bot.step(); }
        else bot.step();
        continue;
      }
      // badly hurt, he eats before anything else: a knockout loses the night
      if (m.hp <= 40 && (m.state === 'idle' || m.state === 'walk')) { const food = ['potion-red', 'stew', 'pie', 'bread', 'turnip'].find(i => have(i) > 0); if (food && bot.act({ kind: 'use', item: food })) continue; }
      // one that is on him comes first (running from it while the others chew the door loses the night), then the one nearest the door
      // (a boss is slow: he keeps out of its reach and deals with whatever is at the door first)
      const onHim = foes.filter(f => w.monsters.brains[f.id]?.target === m.id && dist(m, f) < (isBoss(f.row) ? 80 : 130)).sort((a, b) => dist(m, a) - dist(m, b));
      // (and a shell that is shut is left for last: nothing can be done to it until it opens at the door or on him)
      bot.fightStep(must(onHim.find(f => !shelled(f)) ?? foes.find(f => !shelled(f)) ?? onHim[0] ?? foes[0], 'a foe'), SHOTS);
    }
    bot.wait(600);
  }

  /** A small job: one of the day's, or one asked because of something that happened. */
  const small = (r: RequestRow): boolean => r.daily === true || r.because !== undefined;
  /** The morning's small jobs: hear out whoever has one, and do the ones a spell in the town settles. */
  function chores(): void {
    for (const r of openRequests(w).filter(small)) {
      if (r.source === 'talk' && !must(w.requests.byId[r.id], `request ${r.id}`).taken) attempt(`hear ${r.from} out`, () => !!bot.talk(r.from));
      for (const g of leaves(r.goal)) {
        // a fire in the town (Tobin's hay): water on every bale still burning
        if (g.kind === 'quench' && r.area === 'town') {
          for (const id of g.props) if (open(r.id) && propStateOf(w, 'town', id) === 'burning') { bot.rest(12); attempt(`do ${r.id}`, () => bot.castAt('town', must(builtArea(w, 'town').props.find(p => p.id === id), `the prop ${id}`), ['water'], 30)); }
          continue;
        }
        if (g.kind !== 'tag' || g.target.kind !== 'prop' || r.area !== 'town') continue;
        const id = g.target.id, prop = must(builtArea(w, 'town').props.find(p => p.id === id), `the prop ${id}`);
        for (let i = 0; i < (g.count ?? 1) && open(r.id); i++) {
          bot.rest(12);
          attempt(`do ${r.id}`, () => id.startsWith('plot-') ? bot.castAt('town', prop, [g.tag], 30) : bot.shootProp('town', id, [g.tag]));
        }
      }
    }
    handIns();
  }
  /** Hand over whatever the open small jobs want that is already in the bag. */
  function handIns(): void {
    for (const r of openRequests(w).filter(q => small(q) && must(w.requests.byId[q.id], `request ${q.id}`).taken)) {
      const want = handIn(r.goal);
      if (want && have(want.item) >= want.count) attempt(`hand in ${r.id}`, () => !!bot.talk(r.from));
    }
  }
  /** Cast an element at a building or a wild thing from right beside it, until `done`. False if a few casts have not done it. */
  function castOn(area: string, prop: string, element: Element, done: () => boolean): boolean {
    for (let n = 0; n < 3 && !done(); n++) {
      const p = bot.travel(area) ? builtArea(w, area).props.find(q => q.id === prop) : undefined;
      if (!p) return done();
      bot.rest(16);
      bot.castAt(area, p, [element], 34);
      bot.wait(40, done);
    }
    return done();
  }
  /** The growing town (game/growth.ts): spend a load of stone on the first home that can have it, let Sela build first, raise whatever has its stones laid, and wake what is finished. */
  function townWork(): void {
    if (!w.town.growing) return;
    if (travellersAsk(w) && bot.use('town', 'sela') && bot.act({ kind: 'welcome', who: 'sela' })) bot.note('let Sela build first');
    if (!bot.travel('town')) return;
    // (a load at a time: one more may have come with the requests done since)
    for (let home = HOMES.find(h => layBlock(w, h.id) === null); home && stonesWait(w.town); home = HOMES.find(h => layBlock(w, h.id) === null)) {
      const id = home.id;
      if (!attempt(`lay the ${id}`, () => bot.use('town', 'stone-load') !== null && bot.act({ kind: 'lay', home: id }))) break;
      bot.note(`gave the ${id} its stones`);
    }
    for (const id of [...HOMES.map(h => h.id), ...NEWCOMERS.map(n => n.building)]) {
      for (let want = wants(w, id); want; want = wants(w, id)) {
        const { element, done } = want;
        if (!attempt(`raise the ${id}`, () => castOn('town', id, element, () => { const now = wants(w, id); return now?.element !== element || now.done !== done; }))) return;
      }
    }
    if (w.town.newcomers['sela']?.look === 'stone' && !boonOn(w, 'bath')) {
      attempt('fill the pool', () => castOn('town', 'pool', 'water', () => w.town.pool !== 'dry'));
      attempt('heat the pool', () => castOn('town', 'pool', 'fire', () => w.town.pool === 'hot'));
      if (builtArea(w, 'town').props.some(p => p.use === BATHE_USE)) bot.use('town', 'pool');
    }
  }
  /** Clear the next wild patch of the hill on the way out. */
  function clearHill(): void {
    const next = w.town.growing ? WILDS.find(r => !w.town.cleared.includes(r.id)) : undefined;
    const piece = next && builtArea(w, 'hill').props.find(p => patchOf(p.id) === next.id);
    if (next && piece) attempt(`clear ${next.id}`, () => castOn('hill', piece.id, next.clears, () => w.town.cleared.includes(next.id)));
  }
  /** Order the first tower upgrade he can pay for, keeping back the gold the bench's repair and the night's food need. */
  function orderUpgrade(): void {
    if (opts.lazy || w.tower.upgrades.order || !ordersOpen(w)) return;
    const keep = canBrew(w) ? 30 : 70;
    const row = UPGRADES.find(u => !hasUpgrade(w, u.id) && !orderBlock(w, u) && w.progress.gold - u.gold >= keep);
    if (!row) return;
    if (!bot.use('town', 'orders')) { note('could not reach the order book'); return; }
    if (bot.act({ kind: 'order', upgrade: row.id })) bot.note(`ordered the ${row.name}`);
  }
  /** Spend every skill point he has, in a fixed order: the second rune slot first, then round the branches. */
  function learnSkills(): void {
    for (const id of LEARN_ORDER) {
      if (skillPoints(w.progress) < 1) return;
      if (!hasSkill(w, id) && bot.act({ kind: 'learn', skill: id })) bot.note(`learned ${id}`);
    }
  }
  /** Is a small job open that wants something beaten in the forest? Then the trip goes on to the far clearing. */
  const hunting = (): boolean => openRequests(w).some(r => small(r) && leaves(r.goal).some(g => g.kind === 'defeat'));

  // --- the days ---------------------------------------------------------------------------------------------

  const days: Record<number, () => void> = {
    1: () => {
      for (let n = 0; n < 40; n++) {
        const beat = w.story.beat;
        if (beat === 'arrive') { bot.wait(90, () => w.story.walkIn <= 0); attempt('talk to Maren', () => !!bot.talk('maren')); }
        else if (beat === 'name') bot.act({ kind: 'name', name: 'Elm Bay' });
        else if (beat === 'follow-maren') follow('maren', beat);
        else if (beat === 'meet') { const left = VILLAGERS.find(v => !must(w.villagers.byId[v.id], `the record of ${v.id}`).met); if (left) attempt(`meet ${left.id}`, () => !!bot.talk(left.id)); }
        else if (beat === 'lantern') {
          const st = w.requests.byId['wick-lantern'];
          if (st?.status === 'open' && st.taken) attempt('light the lantern', () => bot.shootProp('town', 'lantern', FIRE));
          else attempt('talk to Wick', () => !!bot.talk('wick'));
        } else if (beat === 'follow-wick') follow('wick', beat);
        else break;
      }
      sleep();
    },
    2: () => {
      takeBoard();
      attempt('talk to Old Fen', () => !!bot.talk('fen'));
      if (open('tobin-plots')) for (const p of builtArea(w, 'town').props.filter(q => q.id.startsWith('plot-'))) { bot.rest(10); attempt(`water ${p.id}`, () => bot.castAt('town', p, WATER, 30)); }
      if (open('maren-hearth')) attempt('light the hearth', () => bot.shootProp('town', 'hearth', FIRE));
      chores();
      if (!opts.lazy) { forest(hunting(), EVENING_START); handIns(); }
      orderUpgrade();
      sleep();
    },
    3: () => {
      takeBoard();
      attempt('hear Old Fen out', () => !!bot.talk('fen'));
      attempt('talk to Tobin', () => !!bot.talk('tobin'));
      if (open('tobin-beetles')) { const c = must(builtArea(w, 'town').props.find(p => p.id === 'cabbages'), 'the cabbages'); attempt('wash the beetles off', () => bot.castAt('town', { x: c.x, y: c.y + 4 }, WATER, 34)); }
      chores();
      forest(true, EVENING_START);
      handIns();
      // the first night is tomorrow: what the forest gave goes into defenses before it goes to Isolde
      if (!opts.lazy) { chop(2, EVENING_START); make('trap', 1); make('barrier', 1); make('ward', 1); }
      thorns(false);
      orderUpgrade();
      sleep();
    },
    4: () => {
      takeBoard();
      if (open('isolde-forge')) for (let i = 0; i < 3 && open('isolde-forge'); i++) { bot.rest(10); attempt('heat the forge', () => bot.shootProp('town', 'forge', FIRE)); }
      if (open('maren-tree')) attempt('clear the tree', () => bot.shootActor('town', 'fallen-tree', FIRE));
      chores();
      if (!opts.lazy) {
        forest(hunting(), 14 * 60);
        handIns();
        make('trap', 2); make('barrier', 1); make('ward', 1);
        setDefenses();
        atStore(() => { while (w.progress.gold >= 8 && have('bread') < 2) buy('bread', 1); });
      }
      night();
    },
    5: () => {
      if (!opts.lazy) atBench(() => { if (!bot.act({ kind: 'repair', repair: 'bench' })) note('could not afford the bench'); });
      attempt('talk to Wick', () => !!bot.talk('wick'));
      if (open('wick-cat')) { const c = must(builtArea(w, 'town').props.find(p => p.id === 'cat-roof'), 'the cat on the roof'); attempt('coax the cat down', () => bot.castAt('town', { x: c.x, y: c.y }, EARTH, 34)); }
      attempt('talk to Old Fen', () => !!bot.talk('fen'));
      if (open('fen-wound')) attempt('mend Old Fen', () => { const fen = bot.villager('fen'); bot.rest(20); return !!fen && bot.walk(p => dist(p, fen) <= 30 && dist(p, fen) >= 12, { moving: true }) && bot.cast(HEAL); });
      thorns(!opts.lazy);
      chores();
      if (!opts.lazy) atStore(() => { if (canBrew(w)) { buy('honey', 1); buy('salt', 1); } });
      forest(true, EVENING_START);
      if (!opts.lazy) chop(2, EVENING_START);
      handIns();
      if (!opts.lazy) brew(have('herb') >= 2 && have('honey') ? 'healing' : 'mana');
      thorns(false);
      orderUpgrade();
      sleep();
    },
    6: () => {
      if (!opts.lazy) { collect(); brew(have('shroom') >= 2 && have('salt') ? 'mana' : 'healing'); }
      takeBoard();
      thorns(!opts.lazy);
      chores();
      if (!opts.lazy) {
        atStore(() => { buy('salt', 1); buy('honey', 1); });
        forest(hunting(), 15 * 60);
        handIns();
        chop(4, 15 * 60 + 30);
        make('trap', 3); make('ward', 2); make('barrier', 2);
        setDefenses();
      }
      orderUpgrade();
      sleep();
    },
    7: () => {
      takeBoard();
      chores();
      if (!opts.lazy) {
        collect();
        atStore(() => { while (w.progress.gold >= 18 && have('pie') < 3) buy('pie', 1); while (w.progress.gold >= 8 && have('bread') < 2) buy('bread', 1); });
      }
      night();
    },
  };

  for (let day = 1; day <= (opts.lastDay ?? 7); day++) {
    if (w.time.day !== day) break;
    const plan = must(days[day], `the plan for day ${day}`);
    bot.playDay(() => { learnSkills(); if (day > 1 && !opts.lazy) { clearHill(); townWork(); } plan(); });
    if (w.time.day === day) { note('the day never ended'); break; }
  }
  report.missed.push(...openRequests(w).map(r => r.id).filter(id => !report.missed.includes(id)));
  for (const r of REQUESTS) if (!w.requests.byId[r.id] && !report.missed.includes(r.id) && r.day <= w.time.day) report.missed.push(r.id);
  report.spells = w.spells.known.length;
  report.hearts = VILLAGERS.reduce((n, v) => n + hearts(w, v.id), 0);
  void unlocked;
  return report;
}
