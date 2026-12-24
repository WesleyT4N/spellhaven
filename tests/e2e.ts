// The built game in a real (headless) browser: it boots without errors, draws, takes real key presses, plays
// sound, and plays out exactly as the same script does in Node. Needs `npm run build` first. Uses scripts/drive.ts.
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { openGame } from '../scripts/drive';
import { describe } from '../src/dev/ascii';
import { play } from '../src/dev/script';
import { DEFAULT_MAGE } from '../src/game/data/story';
import { UPGRADES } from '../src/game/data/upgrades';
import { WALK_SPEED } from '../src/game/mage';
import { line, withTown } from '../src/game/script';
import { newWorld, type World } from '../src/game/world';
import { stateIn } from '../src/game/here';
import { must } from '../src/must';
import { list, num, parseObj, str } from './helpers/json';
import { within } from '../src/engine/gfx';
import { runeSlot } from '../src/scenes/layout';

/** Watch a new game's opening to the end: coming up from black, its three lines, each read for a moment and pressed past, and the camera's way back. */
const PAST_CARD = 'live 90; ui confirm; live 20; ui confirm; live 20; ui confirm; live 60';

// The test is in parts, each starting from a game of its own. `E2E_PART=keys` runs one part alone (CI runs each part
// as its own job, side by side, so the wait is the longest part); with it unset, all of them run in order on one page.
const PARTS = ['scripted', 'keys', 'touch', 'title'] as const;
type Part = typeof PARTS[number];
const only = process.env.E2E_PART === '' ? undefined : process.env.E2E_PART;
if (only !== undefined && !PARTS.some(p => p === only)) {
  console.error(`No such part: ${only}. The parts are: ${PARTS.join(', ')}`);
  process.exit(2);
}

const game = await openGame({ seed: 5, width: 640, height: 384, outDir: 'shots/e2e' });
/** Runs a part unless E2E_PART names another, and says how long it took. */
const part = async (name: Part, body: () => Promise<void>): Promise<void> => {
  if (only !== undefined && only !== name) return;
  const started = Date.now();
  await body();
  console.log(`e2e ${name}: ok in ${((Date.now() - started) / 1000).toFixed(1)} s`);
};
try {
  // the screen's width in game pixels: its height is always 384
  const w = await game.page.evaluate(() => { const cv = document.getElementById('game'); if (!(cv instanceof HTMLCanvasElement)) throw new Error('no canvas with the id "game"'); return cv.width / (cv.height / 384); });

  // scripted play on the stopped clock: boot, Node and the browser agreeing, menus, store and bench, a fight, the
  // defense night, talk, requests, the forest and the garden
  await part('scripted', async () => {
    // it booted, and the canvas holds a picture and not one flat colour
    assert.deepEqual(game.errors, []);
    const colours = await game.page.evaluate(async () => {
      await new Promise<void>(r => requestAnimationFrame(() => requestAnimationFrame(() => r())));
      const cv = document.getElementById('game'), ctx = cv instanceof HTMLCanvasElement ? cv.getContext('2d') : null;
      if (!cv || !ctx) throw new Error('no 2D canvas with the id "game"');
      const px = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height).data;
      const seen = new Set<number>();
      for (let i = 0; i < px.length; i += 4 * 23) seen.add(((px[i] ?? 0) << 16) | ((px[i + 1] ?? 0) << 8) | (px[i + 2] ?? 0));
      return seen.size;
    });
    assert.ok(colours > 30, `the screen shows the town (${colours} colours sampled)`);

    // the same script gives the same world in the browser build and in Node, to the last number
    // (monsters are kept calm here so the fireball finds its target; the fight further down runs them)
    const script = 'calm; monster capling 45.5 6.8; monster bramble-imp 43 6; walk e 60; walk se 30; rune 1; face e; cast; wait 50; tp 44 8.6; face ne; cast; wait 70; rune 3; rune 2; cast; wait 40; rune 1; rune 1; cast; wait 60; mana 2; rune 1; cast; mana 100; tp 26.7 12.8; face n; interact';
    await game.run(script);
    const node = newWorld(5);
    play(node, script);
    const browser = await game.hook(r => JSON.stringify(r.world));
    assert.deepEqual(JSON.parse(browser), JSON.parse(JSON.stringify(node)), 'the browser and Node agree');
    assert.equal(await game.hook(r => r.describe()), describe(node));
    // the fireball hurts a monster and the great fireball, aimed at it by the aim assist, finishes it
    assert.ok(!stateIn(node, 'town').actors.some(a => a.row === 'capling'), 'the script killed the Capling it put down');
    // the script ended by reading the board in the square: the request board is open over the world
    assert.equal(await game.hook(r => r.overlays()), 1, 'using the board opens the request board');
    await game.run('shot board; ui cancel');
    assert.equal(await game.hook(r => r.overlays()), 0);

    // effects play from the events, and the world waits while the pause menu is open
    await game.run('cast; wait 37');
    assert.ok(await game.hook(r => r.fx()) > 0, 'a spell going off starts an effect');
    // the fizzle in the script put a note on screen, and the grimoire opens over the world and shuts by its own key
    assert.ok((await game.hook(r => r.toasts())).some((n: string) => /Not enough mana/.test(n)), 'a fizzle says so');
    await game.run('grimoire; shot grimoire');
    assert.equal(await game.hook(r => r.overlays()), 1);
    await game.run('grimoire');
    assert.equal(await game.hook(r => r.overlays()), 0);

    const stepBefore = await game.hook(r => r.world.step);
    await game.run('pause; shot paused');
    assert.equal(await game.hook(r => r.overlays()), 1);
    await game.hook(r => r.step(30, { x: 1 }));
    assert.equal(await game.hook(r => r.world.step), stepBefore, 'the world does not step under an overlay');
    await game.run('ui confirm');
    assert.equal(await game.hook(r => r.overlays()), 0);

    // tapping the pause menu's button closes it too, and a tap elsewhere does not
    await game.run('pause; tap 10 10');
    assert.equal(await game.hook(r => r.overlays()), 1);
    await game.run(`tap ${Math.round(w / 2)} 160`);
    assert.equal(await game.hook(r => r.overlays()), 0);

    // sound: audio is started as the page opens. This browser lets a page play at once, so with no key pressed
    // yet the context runs and the town's music is already playing; the script's sounds were asked for
    await game.page.waitForFunction(() => { const a = window.spellhaven.audio(); return a.running && a.music === 'audio/music/town-day.mp3'; }, undefined, { timeout: 5000 });
    const early = await game.hook(r => r.audio());
    assert.equal(early.wanted, 'audio/music/town-day.mp3');
    assert.ok(early.log.some((e: { path: string }) => e.path === 'audio/sfx/ui-open.mp3'), 'the pause menu asked for its sound');

    // menu sounds: moving ticks, Options opening over the pause menu has the opening sound, choosing a key row (the
    // menu stays open, waiting for a key) is the select sound, and backing out the closing one
    await game.run('pause; ui down; ui confirm; ui down; ui down; ui down; ui confirm');
    assert.equal(await game.hook(r => r.overlays()), 2);
    const menuLog = (await game.hook(r => r.audio())).log.map((e: { path: string }) => e.path.replace('audio/sfx/', '').replace('.mp3', '')).slice(-7);
    assert.deepEqual(menuLog, ['ui-open', 'ui-move', 'ui-open', 'ui-move', 'ui-move', 'ui-move', 'ui-select']);

    // the store and the bench: their screens open on interact, a choice steps the world once under the screen,
    // and the bench brews by the clock
    await game.hook(r => r.reset(5));
    await game.run('calm; gold 60; give herb 5; give shroom 2; tp 28.8 12.2; face n; interact');
    assert.equal(await game.hook(r => r.overlays()), 1, 'the store opens');
    // the newest goods head the list and honey is the ninth, so the list scrolls on the way to it
    await game.run(`${'ui down; '.repeat(8)}ui confirm; shot store`);
    assert.ok(await game.hook(r => r.world.progress.gold === 54 && r.world.bag.items.honey === 1), 'Enter buys the good the list was moved to');
    await game.run('ui cancel; area tower-workshop; tp 4.4 3.6; face n; interact; ui confirm; shot bench');
    assert.ok(await game.hook(r => r.world.progress.unlocks.includes('brewing')), 'the bench is mended from its screen');
    const brewed = await game.run('ui confirm; ui cancel; pass 180; wait 2; interact; wait 2; mana 10; quick 2; wait 40; shot tower');
    assert.ok(brewed.some(l => l.startsWith('brew-ready')) && brewed.some(l => l.startsWith('brew-collected')), 'the potion brews and is taken');
    assert.ok(await game.hook(r => r.world.bag.items['potion-red'] === 1 && r.overlays() === 0));

    // a fight draws: monsters wind up and hit, the hit pause holds the world, and sparks and numbers play with no errors
    await game.hook(r => r.reset(5));
    const fight = await game.run('monster capling 43 6; monster bramble-imp 45.5 6.8; monster lantern-shade 46.5 9.5; tp 46.5 8.3; wait 150; shot fight');
    assert.ok(fight.some(l => l.startsWith('monster-windup')) && fight.some(l => l.startsWith('hit ')), 'the monsters warned and hit');
    assert.ok(await game.hook(r => r.world.mage.hp < r.world.mage.maxHp && r.world.monsters.feel.frozen > 0), 'the mage was hurt and the world paused for it');
    const sparks = await game.hook(r => { for (let i = 0; i < 600; i++) if (r.step(1).some((e: { type: string }) => e.type === 'hit')) return r.fx(); return -1; });
    assert.ok(sparks > 0, 'a hit starts a spark');
    // the defense night: the bag's Craft tab opens by its key from day 3 and makes a trap, which is set down from the hotbar; at dusk on day 7 the
    // inn gets its health bar, the villagers are inside, a wave walks in, and it all draws with no errors
    await game.hook(r => r.reset(5));
    await game.run('craft');
    assert.equal(await game.hook(r => r.overlays()), 0, 'no craft tab before there is something to make');
    await game.run('calm; day 4; give thorn 4; give firewood 4; wait 1; tp 24 17.5; face s; craft; shot craft');
    assert.equal(await game.hook(r => r.overlays()), 1);
    // confirm makes the chosen defense: it goes on the hotbar and the screen stays open. Held, the action key sets it down
    await game.run('ui confirm');
    assert.deepEqual(await game.hook(r => [r.overlays(), r.world.bag.bar[1], r.world.bag.items.trap]), [1, 'trap', 1]);
    const set = await game.run('ui cancel; next; shot hotbar; cast; wait 20');
    assert.ok(set.some(l => l.startsWith('defense-placed')), 'the action key sets down the defense in hand');
    assert.deepEqual(await game.hook(r => [r.overlays(), r.world.defense.placed.length, r.fx() > 0, r.world.bag.held]), [0, 1, true, 0]);
    // the day of the night shows its signs: a page on waking, the scout at the east gate (he is in town), and the gate again at the bell.
    // Each holds the world until it is read or cut short
    const morning = await game.run('calm off; day 2; wait 1; shot omen');
    assert.ok(morning.some(l => l.startsWith('night-omen') && l.includes('omen=morning')), 'the morning of the night has its page');
    assert.equal(await game.hook(r => r.overlays()), 1);
    // once the page is read the world moves again, and the first thing it shows is the scout
    await game.run('ui confirm; live 40; ui confirm; live 20; ui confirm; live 20; ui confirm; live 60; live 110; shot scout');
    assert.deepEqual(await game.hook(r => r.world.defense.omens.shown), ['morning', 'scout'], 'the scout is seen at the gate');
    assert.equal(await game.hook(r => r.overlays()), 1);
    await game.run('ui cancel; live 80');
    assert.equal(await game.hook(r => r.overlays()), 0, 'cancel cuts the look at the gate short');
    const bell = await game.run('clock 17:59; wait 70; live 110; shot dusk');
    assert.ok(bell.some(l => l.startsWith('bell-rang')) && bell.some(l => l.includes('omen=dusk')), 'the bell rings and the gate is shown again');
    await game.run('ui cancel; live 80');
    assert.equal(await game.hook(r => r.overlays()), 0);
    const dusk = await game.run('clock 20:59; wait 70; wait 420; shot night');
    assert.ok(dusk.some(l => l.startsWith('night-started')) && dusk.some(l => l.startsWith('monster-arrived')), 'night fell and the first wave came');
    assert.ok(await game.hook(r => (r.world.defense.night?.innHp ?? 0) > 0 && r.world.defense.sheltered.length === 5));
    await game.hook(r => r.reset(5));
    // talking to a villager opens the talk box over a waiting world; confirm finishes the line, then closes the box
    await game.hook(r => r.reset(5));
    const talk = await game.run('tp 20.5 12.4; face e; interact');
    assert.ok(talk.some(l => l.startsWith('talk villager=maren')), 'Maren says a line');
    assert.equal(await game.hook(r => r.overlays()), 1);
    await game.run('wait 30; shot talk');
    // the line is babbled in Maren's voice as it types out
    const spoken = (await game.hook(r => r.audio())).log.filter((e: { path: string }) => e.path.startsWith('audio/sfx/voice/soft-'));
    assert.ok(spoken.length >= 4, 'Maren is heard saying her line');
    await game.run('ui confirm');
    assert.equal(await game.hook(r => r.overlays()), 1, 'the first confirm shows the whole line');
    await game.run('ui confirm');
    assert.equal(await game.hook(r => [r.overlays(), r.world.step, r.world.villagers.byId.maren?.friendship].join()), '0,1,10');

    // requests: on day 2 the board holds notes, confirm takes the first, and the log (J) lists it once the world steps
    await game.hook(r => r.reset(5));
    await game.run('calm; day 1; wait 1; tp 26.7 12.8; face n; interact; ui confirm; shot board-taken; ui cancel; wait 2');
    assert.ok(await game.hook(r => r.world.time.day === 2 && r.world.requests.byId['maren-hearth']?.taken === true), 'the first note on the board was taken');
    await game.run('requests; shot request-log');
    assert.equal(await game.hook(r => r.overlays()), 1);
    await game.run('requests');
    assert.equal(await game.hook(r => r.overlays()), 0, 'the requests key closes the log');

    // the forest: the road leads there, a herb is picked: it pops out onto the ground, flies to him with a note over him, and the bag screen shows it
    await game.hook(r => r.reset(5));
    await game.run('tp 45 12; walk e 100; shot forest');
    assert.equal(await game.hook(r => r.world.mage.area), 'forest');
    await game.run('tp 7 10.7; face n; interact; wait 12; shot drops-spilled');
    assert.ok(await game.hook(r => r.world.drops.list.length) >= 1 && await game.hook(r => r.world.bag.items.herb ?? 0) === 0, 'the herbs are in the air, not yet in the bag');
    await game.run('wait 58; shot gathered');
    const herbs = await game.hook(r => r.world.bag.items.herb ?? 0);
    assert.ok(herbs >= 1 && await game.hook(r => r.world.drops.list.length) === 0 && await game.hook(r => r.notes()) === 1, 'the herbs flew into the bag and one note floats up');
    const forestNode = newWorld(5);
    play(forestNode, 'tp 45 12; walk e 100; tp 7 10.7; face n; interact; wait 12; wait 58');
    assert.deepEqual(JSON.parse(await game.hook(r => JSON.stringify(r.world))), JSON.parse(JSON.stringify(forestNode)), 'gathering plays the same in Node');
    // the garden: an earth spell makes the grass in front of him a plot, a seed goes in, water wets it, and two watered nights later it is picked
    await game.hook(r => r.reset(5));
    await game.run('area hill; give herb-seed 1; tp 23.5 12.2; face n; rune 3; cast; wait 60; interact; rune 2; cast; wait 60; shot garden-sown');
    assert.deepEqual(await game.hook(r => r.world.garden.plots['hill:23,11']), { area: 'hill', tx: 23, ty: 11, crop: 'herb', growth: 0, watered: true });
    await game.run('day 1; wait 2; rune 2; cast; wait 60; day 1; wait 2; shot garden-ripe; interact; wait 70');
    assert.ok(await game.hook(r => r.world.bag.items.herb ?? 0) >= 2 && await game.hook(r => r.notes()) === 1, 'the herbs are in the bag and a note floats up');
    await game.run('bag; shot bag');
    assert.equal(await game.hook(r => r.overlays()), 1);
    await game.run('bag');
    assert.equal(await game.hook(r => r.overlays()), 0, 'the bag key closes the bag screen');
    await game.run('bag; ui cancel');
    assert.equal(await game.hook(r => r.overlays()), 0);

    // on his way up the tower's stairs the picture holds still: nothing kicks or shudders it, though the world stands still
    await game.run(`${UPGRADES.map(u => `upgrade ${u.id}; wait 2`).join('; ')}; area tower; clock 10:00; tp 1.7 3.45`);
    const climb = await game.hook(r => {
      let steps = 0;
      const kicks: string[] = [];
      for (let i = 0; i < 150 && r.world.mage.area === 'tower'; i++) {
        r.step(1, { y: -1 });
        if (r.world.crossing > 0) steps++;
        const k = r.kick();
        if (k.x || k.y) kicks.push(`${i}: ${k.x},${k.y}`);
      }
      return { area: r.world.mage.area, steps, kicks };
    });
    assert.ok(climb.area === 'tower-workshop' && climb.steps > 60, `he climbed to the workshop (${climb.area}, ${climb.steps} steps)`);
    assert.deepEqual(climb.kicks, [], 'the picture holds still on the stairs');

    // a look in on somewhere else gives the stage back: the mage comes into the queen's hall, one frame of it is drawn, the town is
    // shown in its place, and after it he stands on the hall's blue stone again and not on the town's grass and roads
    await game.run('way 1; siege before; area hall; live 1; shot hall-first');
    await game.run('live 1; live 200; shot look-in; ui cancel; live 100; shot hall-again');
    assert.deepEqual(await game.hook(r => [r.world.mage.area, r.world.siege.shown, r.overlays()]), ['hall', true, 0], 'the look in on the town came and went');
    const floor = await game.page.evaluate(async shot => {
      const pic = await createImageBitmap(await (await fetch(`data:image/png;base64,${shot}`)).blob()), cv = new OffscreenCanvas(pic.width, pic.height), ctx = cv.getContext('2d');
      if (!ctx) throw new Error('no 2D canvas');
      ctx.drawImage(pic, 0, 0);
      const px = ctx.getImageData(pic.width * 0.3, pic.height * 0.47, pic.width * 0.1, pic.height * 0.13).data, sum = { r: 0, g: 0, b: 0 };
      for (let i = 0; i < px.length; i += 4) { sum.r += px[i] ?? 0; sum.g += px[i + 1] ?? 0; sum.b += px[i + 2] ?? 0; }
      return sum;
    }, (await game.page.screenshot()).toString('base64'));
    assert.ok(floor.b > floor.g && floor.b > floor.r, `the hall has its own floor after the look in (${JSON.stringify(floor)})`);
  });

  await part('keys', async () => {
    // real keys on the game's own clock: D walks east, Shift dodges, Escape pauses and unpauses
    await game.hook(r => { r.reset(5); r.manual(false); });
    const x0 = await game.hook(r => r.world.mage.x);
    await game.page.keyboard.down('KeyD');
    await game.page.waitForFunction(x => window.spellhaven.world.mage.x > x + 20, x0, { timeout: 5000 });
    await game.page.keyboard.up('KeyD');
    const walked = await game.hook(r => ({ x: r.world.mage.x, step: r.world.step, dir: r.world.mage.dir }));
    assert.equal(walked.dir, 'east');
    assert.ok(walked.x - x0 <= walked.step * WALK_SPEED / 60 + 1e-6, 'never faster than a walk');
    await game.page.keyboard.down('ShiftLeft');
    await game.page.waitForFunction(() => window.spellhaven.world.mage.dodgeCd > 0, undefined, { timeout: 5000 });
    await game.page.keyboard.up('ShiftLeft');
    await game.page.waitForFunction(() => window.spellhaven.world.mage.state !== 'dodge', undefined, { timeout: 5000 });
    assert.ok(await game.hook(r => r.world.mage.x) > walked.x, 'he dodged the way he faced');
    // a rune by key, a second by clicking its slot in the HUD, then K casts what the two make; G is the grimoire
    await game.page.keyboard.press('KeyI');
    await game.page.waitForFunction(() => window.spellhaven.world.spells.combo.join() === 'water', undefined, { timeout: 5000 });
    const box = must(await game.page.locator('#game').boundingBox(), 'the canvas on the page');
    const scale = box.height / 384;
    let slot = runeSlot(2);
    within({ x: 0, w }, () => { slot = runeSlot(2); });
    await game.page.mouse.click(box.x + (slot.x + slot.w / 2) * scale, box.y + (slot.y + slot.h / 2) * scale);
    await game.page.waitForFunction(() => window.spellhaven.world.spells.combo.join() === 'water,earth', undefined, { timeout: 5000 });
    await game.page.keyboard.press('KeyK');
    // a cast takes its wind-up in game steps, and a frame owes at most 100 ms of them: on CI's software GL a frame takes
    // longer than that, so game time runs slower than the clock and 5 s of waiting can hold less than the wind-up
    await game.page.waitForFunction(() => window.spellhaven.world.spells.known.includes('heal'), undefined, { timeout: 20000 });
    // the hotbar: the staff is in hand; clicking an empty slot empties his hand, where a rune key does nothing, and E takes the staff up again
    assert.deepEqual(await game.hook(r => [r.world.bag.held, r.world.bag.bar[0]]), [0, 'staff']);
    await game.page.mouse.click(box.x + (w / 2 - 97 + 2 * 33 + 15) * scale, box.y + (384 - 38 + 15) * scale);
    await game.page.waitForFunction(() => window.spellhaven.world.bag.held === 2, undefined, { timeout: 5000 });
    await game.page.keyboard.press('KeyU');
    await game.page.keyboard.press('KeyE');
    await game.page.waitForFunction(() => window.spellhaven.world.bag.held === 0, undefined, { timeout: 5000 });
    assert.equal(await game.hook(r => r.world.spells.combo.join()), 'water,earth', 'no rune was pressed without the staff in hand');
    // the number row takes a slot in hand: 3 is the empty third slot, 1 the staff again
    await game.page.keyboard.press('Digit3');
    await game.page.waitForFunction(() => window.spellhaven.world.bag.held === 2, undefined, { timeout: 5000 });
    await game.page.keyboard.press('Digit1');
    await game.page.waitForFunction(() => window.spellhaven.world.bag.held === 0, undefined, { timeout: 5000 });
    // and so does the mouse wheel: with only the staff on the bar, a turn from an empty slot takes it up again
    await game.page.keyboard.press('Digit3');
    await game.page.waitForFunction(() => window.spellhaven.world.bag.held === 2, undefined, { timeout: 5000 });
    await game.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await game.page.mouse.wheel(0, 100);
    await game.page.waitForFunction(() => window.spellhaven.world.bag.held === 0, undefined, { timeout: 5000 });
    // the bag screen with a real mouse: bread is dragged from the pack onto the fourth slot of the hotbar, then along the bar to the second
    await game.page.evaluate(() => { window.spellhaven.world.bag.items.bread = 2; });
    await game.page.keyboard.press('KeyB');
    await game.page.waitForFunction(() => window.spellhaven.overlays() === 1, undefined, { timeout: 5000 });
    const breadAt = await game.hook(r => ['staff', 'herb', 'shroom', 'ore', 'honey', 'salt', 'bread'].filter(id => (r.world.bag.items[id] ?? 0) > 0).indexOf('bread'));
    const bagLeft = Math.round((w - 422) / 2) + 20, px = (x: number, y: number): [number, number] => [box.x + x * scale, box.y + y * scale];
    const dragTo = async (from: [number, number], to: [number, number], name?: string): Promise<void> => {
      await game.page.mouse.move(...px(...from));
      await game.page.mouse.down();
      await game.page.mouse.move(...px((from[0] + to[0]) / 2, (from[1] + to[1]) / 2), { steps: 2 });
      await game.page.mouse.move(...px(...to), { steps: 2 });
      await game.page.waitForTimeout(100);
      if (name) await game.shot(`shots/${name}.png`);
      await game.page.mouse.up();
    };
    await dragTo([bagLeft + (breadAt % 6) * 38 + 17, 91 + Math.floor(breadAt / 6) * 38 + 17], [bagLeft + 3 * 38 + 17, 278], 'bag-drag');
    await game.page.waitForFunction(() => window.spellhaven.world.bag.bar[3] === 'bread', undefined, { timeout: 5000 });
    await dragTo([bagLeft + 3 * 38 + 17, 278], [bagLeft + 38 + 17, 278]);
    await game.page.waitForFunction(() => { const b = window.spellhaven.world.bag.bar; return b[1] === 'bread' && b[3] === null; }, undefined, { timeout: 5000 });
    // dragged off the bar, it comes off; the staff stays in hand through all of it
    await dragTo([bagLeft + 38 + 17, 278], [bagLeft + 2 * 38 + 17, 200]);
    await game.page.waitForFunction(() => !window.spellhaven.world.bag.bar.includes('bread'), undefined, { timeout: 5000 });
    assert.deepEqual(await game.hook(r => [r.world.bag.held, r.world.bag.bar[0], r.overlays()]), [0, 'staff', 1]);
    await game.page.keyboard.press('KeyB');
    await game.page.waitForFunction(() => window.spellhaven.overlays() === 0, undefined, { timeout: 5000 });
    await game.page.keyboard.press('KeyG');
    await game.page.waitForFunction(() => window.spellhaven.overlays() === 1, undefined, { timeout: 5000 });
    await game.page.keyboard.press('KeyG');
    await game.page.waitForFunction(() => window.spellhaven.overlays() === 0, undefined, { timeout: 5000 });
    await game.page.keyboard.press('Escape');
    await game.page.waitForFunction(() => window.spellhaven.overlays() === 1, undefined, { timeout: 5000 });
    await game.page.keyboard.press('Escape');
    await game.page.waitForFunction(() => window.spellhaven.overlays() === 0, undefined, { timeout: 5000 });
    await game.page.keyboard.press('KeyB');
    await game.page.waitForFunction(() => window.spellhaven.overlays() === 1, undefined, { timeout: 5000 });
    await game.page.keyboard.press('KeyB');
    await game.page.waitForFunction(() => window.spellhaven.overlays() === 0, undefined, { timeout: 5000 });

    // those key presses started the audio: every sound decoded, the town's music looping, a cast heard, and
    // real signal reaching the output until the mute key silences it
    await game.page.waitForFunction(() => { const a = window.spellhaven.audio(); return a.running && a.music === 'audio/music/town-day.mp3'; }, undefined, { timeout: 5000 });
    const sfxFiles = readdirSync(new URL('../assets/audio/sfx/', import.meta.url)).length;
    await game.page.waitForFunction(n => window.spellhaven.audio().decoded >= n + 1, sfxFiles, { timeout: 5000 });
    await game.page.keyboard.press('Space');
    await game.page.waitForFunction(() => window.spellhaven.audio().log.some(e => e.path === 'audio/sfx/cast-charge.mp3' && e.heard), undefined, { timeout: 5000 });
    await game.page.waitForFunction(() => window.spellhaven.audio().level > 0.02, undefined, { timeout: 5000 });
    await game.page.keyboard.press('KeyM');
    await game.page.waitForFunction(() => { const a = window.spellhaven.audio(); return a.muted && a.level === 0; }, undefined, { timeout: 5000 });
    await game.page.keyboard.press('KeyM');
    await game.page.waitForFunction(() => { const a = window.spellhaven.audio(); return !a.muted && a.level > 0.02; }, undefined, { timeout: 5000 });
  });

  await part('touch', async () => {
    // a game of its own with the clock running, as the keys part leaves it
    await game.hook(r => { r.reset(5); r.manual(false); });
    // touch, with real pointer events and the game's own clock running. The buttons are where touch.ts puts them.
    const send = (type: string, gx: number, gy: number, id = 7): Promise<void> => game.page.evaluate(([type, x, y, vw, id]) => {
      const cv = document.getElementById('game');
      if (!cv) throw new Error('no canvas with the id "game"');
      const r = cv.getBoundingClientRect();
      cv.dispatchEvent(new PointerEvent(type, { pointerType: 'touch', pointerId: id, bubbles: true,
        clientX: r.left + x * r.width / vw, clientY: r.top + y * r.height / 384 }));
    }, [type, gx, gy, w, id] as const);
    const touch = async (gx: number, gy: number): Promise<void> => { await send('pointerdown', gx, gy); await send('pointerup', gx, gy); };
    const buttons: Array<{ id: string; x: number; y: number }> = await game.hook(r => r.touchButtons());
    const at = (id: string): { x: number; y: number } => must(buttons.find(b => b.id === id), `the ${id} button`);
    const press = (id: string): Promise<void> => touch(at(id).x, at(id).y);
    // as with game.hook: `fn` runs in the page on the live World, and what comes back is what it returns
    const world = <T>(fn: (w: World) => T): Promise<T> => game.page.evaluate<T>(`(${fn.toString()})(window.spellhaven.world)`);
    const until = (fn: (w: World) => boolean): Promise<unknown> => game.page.waitForFunction(`(${fn.toString()})(window.spellhaven.world)`, undefined, { timeout: 5000 });
    const rested = (): Promise<unknown> => until(w => w.mage.state === 'idle' && w.mage.dodgeCd === 0);
    // written as text: a named function handed over by tsx would carry a helper the page does not have
    const frames = (n: number): Promise<void> => game.page.evaluate<void>(`new Promise(done => { let n = ${n}; (function tick() { if (--n < 0) done(); else requestAnimationFrame(tick); })(); })`);
    await rested();
    // every short sound decoded first: run as a CI job of its own, this part does not follow the keys part's wait
    const sfxCount = readdirSync(new URL('../assets/audio/sfx/', import.meta.url)).length;
    await game.page.waitForFunction(n => window.spellhaven.audio().decoded >= n, sfxCount, { timeout: 10000 });
    // and the audio running: a touch starts it, but the browser resumes it a moment later, so a first press can come
    // before it runs and go unheard (a slow runner showed it). The game listens for this on the window too
    await game.page.evaluate(() => window.dispatchEvent(new Event('touchend')));
    await game.page.waitForFunction(() => window.spellhaven.audio().running, undefined, { timeout: 10000 });
    const charges = (): Promise<number> => game.page.evaluate(() => window.spellhaven.audio().log.filter(e => e.path === 'audio/sfx/cast-charge.mp3').length);
    let before = await charges();
    // the dodge button dodges and does not cast
    await press('dodge');
    await until(w => w.mage.dodgeCd > 0);
    await rested();
    assert.equal(await charges(), before, 'the dodge button did not cast');
    assert.ok(await game.page.evaluate(() => window.spellhaven.audio().log.some(e => e.path === 'audio/sfx/dodge.mp3' && e.heard)), 'the dodge is heard');
    // open ground presses nothing: only the cast button casts
    await touch(w - 40, 150);
    await frames(6);
    assert.equal(await charges(), before, 'a touch on open ground did not cast');
    // rune buttons build the combination and the cast button casts it
    await press('rune2');
    await until(w => w.spells.combo.join() === 'earth');
    await press('rune0');
    await until(w => w.spells.combo.join() === 'earth,fire');
    await press('cast');
    await until(w => w.mage.state === 'cast' && w.mage.casting === 'magma');
    // and a dodge tapped mid-cast interrupts it
    await press('dodge');
    await until(w => w.mage.state === 'dodge');
    await rested();
    // with runes pressed, the cast button held and flicked up casts them as a bolt; flicked left, as a spray (cast
    // already, they are cast again in the new shape); up and a little left, as a wall. Flicked down it casts nothing
    const flick = async (id: string, dx: number, dy: number): Promise<void> => {
      const b = at(id);
      await send('pointerdown', b.x, b.y, 9);
      await send('pointermove', b.x + dx, b.y + dy, 9);
      await send('pointerup', b.x + dx, b.y + dy, 9);
    };
    await press('rune1');
    await until(w => w.spells.combo.join() === 'water');
    await flick('cast', 0, -24);
    await until(w => w.mage.state === 'cast' && w.mage.casting === 'sprinkle:bolt');
    await press('dodge');
    await rested();
    await flick('cast', -24, 0);
    await until(w => w.mage.state === 'cast' && w.mage.casting === 'sprinkle');
    await press('dodge');
    await rested();
    await press('rune2');
    await until(w => w.spells.combo.join() === 'earth');
    await flick('cast', -12, -21);
    await until(w => w.mage.state === 'cast' && w.mage.casting === 'sprout:wall');
    await press('dodge');
    await rested();
    before = await charges();
    await flick('cast', 0, 24);
    await frames(6);
    assert.equal(await charges(), before, 'the cast button flicked down casts nothing');
    // the clear button drops the runes pressed, and with none pressed it is not there to press
    await press('rune1');
    await until(w => w.spells.combo.join() === 'water');
    await press('clear');
    await until(w => w.spells.combo.length === 0);
    before = await charges();
    await press('clear');
    await frames(6);
    assert.equal(await charges(), before, 'the hidden clear button pressed nothing');
    // the stick walks while another finger presses a button
    const stickX0 = await world(w => w.mage.x);
    await send('pointerdown', 70, 300, 8);
    await send('pointermove', 110, 300, 8);
    await until(w => w.mage.state === 'walk' && w.mage.vx > 0);
    await press('dodge');
    await until(w => w.mage.state === 'dodge' && w.mage.dir === 'east');
    await send('pointerup', 110, 300, 8);
    await rested();
    assert.ok(await world(w => w.mage.x) > stickX0 + 20, 'the stick walked him east');
    await game.page.screenshot({ path: 'shots/e2e/touch.png' }).catch(() => {});
    // the menu buttons open their screens, and close them again
    const overlays = (): Promise<number> => game.hook(r => r.overlays());
    for (const id of ['bag', 'grimoire']) {
      await press(id);
      await game.page.waitForFunction(() => window.spellhaven.overlays() === 1, undefined, { timeout: 5000 });
      await press(id);
      await game.page.waitForFunction(() => window.spellhaven.overlays() === 0, undefined, { timeout: 5000 });
    }
    await press('pause');
    await game.page.waitForFunction(() => window.spellhaven.overlays() === 1, undefined, { timeout: 5000 });
    const step = await world(w => w.step);
    await frames(6);
    assert.equal(await world(w => w.step), step, 'the pause button stops the World');
    await touch(Math.round(w / 2), 160);
    await game.page.waitForFunction(() => window.spellhaven.overlays() === 0, undefined, { timeout: 5000 });
    assert.equal(await overlays(), 0);
    // with a villager in front of him the big button is the use button: it talks, and does not cast
    await game.page.evaluate(() => { const w = window.spellhaven.world, v = w.areas.town?.actors.find(a => a.kind === 'villager'); if (!v) throw new Error('no villager in town'); w.mage.x = v.x; w.mage.y = v.y + 20; w.mage.dir = 'north'; w.mage.vx = w.mage.vy = 0; });
    await press('cast');
    await game.page.waitForFunction(() => window.spellhaven.overlays() === 1, undefined, { timeout: 5000 });

    // typing the mage's name opens a phone's keyboard, which leaves the window a third of its height: the game keeps its
    // size, with the name's box in the part still in sight, and is whole again once the keyboard has gone
    await game.hook(r => { r.clearSave(); r.title(); });
    await frames(4);
    await game.hook(r => { r.ui({ confirm: true }); r.ui({}); });
    const lay = (): Promise<{ w: number; h: number; top: number; name: number }> => game.page.evaluate(() => {
      const cv = document.querySelector('#game'), field = document.querySelector('input');
      if (!cv || !field) throw new Error('no canvas or no text box');
      const c = cv.getBoundingClientRect();
      return { w: Math.round(c.width), h: Math.round(c.height), top: Math.round(c.top), name: field.getBoundingClientRect().bottom };
    });
    await game.page.waitForFunction(() => document.activeElement instanceof HTMLInputElement, undefined, { timeout: 5000 });
    await frames(4);
    const size = must(game.page.viewportSize(), 'the window'), open = await lay();
    await game.page.setViewportSize({ width: size.width, height: Math.round(size.height * 0.35) });
    await game.page.waitForFunction(h => window.innerHeight < h / 2, size.height);
    await frames(6);
    await game.hook(r => { r.ui({}); });
    await game.page.screenshot({ path: 'shots/e2e/keyboard.png' }).catch(() => {});
    const typing = await lay();
    assert.deepEqual([typing.w, typing.h, typing.top], [open.w, open.h, 0], 'the game keeps its size under the keyboard');
    assert.ok(typing.name < size.height * 0.35, `the name is in sight (${typing.name})`);
    await game.page.setViewportSize(size);
    await game.page.waitForFunction(h => window.innerHeight === h, size.height);
    await frames(6);
    await game.hook(r => { r.ui({}); });
    assert.deepEqual(await lay(), open, 'and it is back as it was');
  });

  await part('title', async () => {
    // the title screen: with no save it offers only a new game, which asks the mage's name, starts day 1 and saves that first morning
    await game.hook(r => { r.clearSave(); r.title(); });
    assert.equal(await game.hook(r => r.scene()), 'title');
    await game.run('ui left; shot title');
    assert.equal(await game.hook(r => r.audio().wanted), 'audio/music/title.mp3', 'the title screen asks for its own music');
    await game.page.waitForFunction(() => window.spellhaven.audio().music === 'audio/music/title.mp3', undefined, { timeout: 5000 });
    await game.run('ui confirm');
    assert.deepEqual(await game.hook(r => [r.scene(), r.saved()]), ['title', null], 'New game asks the mage\'s name first');
    await game.run('keys KeyN KeyE KeyL KeyL; shot mage-name; keys Enter');
    assert.equal(await game.hook(r => r.scene()), 'play');
    assert.deepEqual(await game.hook(r => [r.saved()?.time.day, r.saved()?.step, r.world.story.mage]), [1, 0, 'Nell']);
    // a new game opens on the road into town, with the story's first lines; reading them to the end lets the world start, and he walks into town
    await game.run('live 90; shot story-card');
    assert.deepEqual(await game.hook(r => [r.overlays(), r.world.step, r.world.story.beat]), [1, 0, 'arrive'], 'the opening card holds the world');
    await game.run(PAST_CARD);
    assert.equal(await game.hook(r => r.overlays()), 0, 'the card lifts once it has been read');
    await game.run('wait 90; shot story-arrive');
    // Maren's welcome ends in the naming screen: a typed name is the town's from then on, and she leads the way
    const welcome = await game.run('tp 24.2 24.1; face n; interact');
    assert.ok(welcome.some(l => l.startsWith('talk villager=maren') && l.includes('Nell')), `Maren greets the mage by the name the player gave\n${welcome.join('\n')}`);
    await game.run('ui confirm; ui confirm; ui confirm; ui confirm; live 2');
    assert.deepEqual(await game.hook(r => [r.overlays(), r.world.story.beat]), [1, 'name'], 'the naming screen is up');
    await game.run('ui confirm; ui cancel; live 2');
    assert.equal(await game.hook(r => r.overlays()), 1, 'it cannot be closed without a name');
    await game.run('keys KeyE KeyL; keys KeyM; keys Space; keys KeyB KeyA; keys KeyY; shot story-name; keys Enter; live 3');
    assert.deepEqual(await game.hook(r => [r.world.story.town, r.world.story.beat, r.overlays()]), ['Elm Bay', 'follow-maren', 1], 'the town is named and Maren answers');
    assert.ok((await game.hook(r => r.toasts())).includes(withTown(line('toast.named'), 'Elm Bay')));
    await game.run('ui confirm; ui confirm; wait 120; shot story-follow');
    assert.equal(await game.hook(r => r.overlays()), 0);
    assert.equal(await game.hook(r => r.audio().wanted), 'audio/music/town-day.mp3', 'starting the game goes back to the town music');

    // the bed asks first; saying yes ends the day, saves the new morning and shows the day's summary
    await game.run('clock 22:00; area tower; tp 6.3 5.9; face e; interact');
    assert.equal(await game.hook(r => r.overlays()), 1, 'the bed asks');
    await game.run('ui cancel; wait 5');
    assert.deepEqual(await game.hook(r => [r.overlays(), r.world.time.day]), [0, 1], 'staying up changes nothing');
    await game.run('interact; ui confirm');
    const night = await game.run('wait 1');
    assert.ok(night.some(l => l.startsWith('day-ended day=1 reason=slept')) && night.some(l => l.startsWith('day-started day=2')), night.join('\n'));
    assert.deepEqual(await game.hook(r => [r.overlays(), r.world.time.day, r.saved()?.time.day, r.saved()?.time.minutes]), [1, 2, 2, 360]);
    await game.run('wait 40; shot summary');
    const frozen = await game.hook(r => r.world.step);
    await game.run('ui confirm');
    assert.deepEqual(await game.hook(r => [r.overlays(), r.world.step]), [0, frozen], 'the summary closes and no time passed under it');

    // leaving saves the day where it is, and after the page is loaded again Continue picks it up exactly there
    await game.run('walk e 45; rune 1; cast; wait 10');
    await game.hook(r => r.leave());
    const left = await game.hook(r => JSON.stringify(r.world));
    assert.equal(str(parseObj(left), 'mage.state'), 'cast', 'saved mid-cast');
    await game.page.reload();
    await game.page.waitForFunction(() => 'spellhaven' in window, undefined, { timeout: 15000 });
    assert.equal(await game.hook(r => r.scene()), 'title', 'the game opens on the title screen');
    await game.hook(r => r.ui({}));
    await game.run('shot title-continue; ui confirm');
    assert.equal(await game.hook(r => r.scene()), 'play');
    assert.deepEqual(JSON.parse(await game.hook(r => JSON.stringify(r.world))), JSON.parse(left), 'Continue loads the day as it was left');

    // New game asks twice before replacing a save; the pause menu's second button saves and goes back to the title
    await game.run('walk s 20; pause; ui down; ui down; shot pause-quit; ui confirm');
    assert.equal(await game.hook(r => r.scene()), 'title');
    const quitAt = await game.hook(r => r.saved()?.step);
    assert.equal(quitAt, num(parseObj(left), 'step') + 20, 'quitting saved');
    await game.run('ui down; ui confirm');
    assert.equal(await game.hook(r => r.scene()), 'title', 'the first press only asks');
    // the name is typed into a real text box over the name (a phone opens its own keyboard for it): typing replaces the name written in
    await game.run('ui confirm');
    await game.hook(r => r.ui({}));
    assert.equal(await game.hook(r => r.scene()), 'title', 'the naming screen is up');
    assert.equal(await game.page.evaluate(() => document.activeElement instanceof HTMLInputElement ? document.activeElement.value : null), DEFAULT_MAGE, 'the text box has the keys, with the script\'s name in it');
    await game.page.keyboard.type('sky lark');
    await game.page.keyboard.press('Enter');
    await game.hook(r => r.ui({}));
    assert.deepEqual(await game.hook(r => [r.scene(), r.world.step, r.saved()?.step, r.world.time.day, r.world.story.mage]), ['play', 0, 0, 1, 'Sky Lark'], 'what was typed is his name, a capital on each word');
    await game.hook(r => r.live(2));
    assert.equal(await game.page.evaluate(() => [...document.querySelectorAll('input')].filter(i => i.style.display !== 'none').length), 0, 'the text box goes with the screen');
    await game.run(PAST_CARD);

    // the dev build's playtest menus: "Jump to" on the title lists the parts of the game, and then one's moments to
    // start from; the pause menu's Start again begins that moment afresh, and its Cheats change the game being played
    await game.hook(r => r.title());
    await game.run('ui down; ui down; ui confirm; shot jump-menu');
    assert.equal(await game.hook(r => r.scene()), 'title', 'the Jump menu is open over the title');
    await game.run('ui right; ui down; ui down; ui down; ui confirm; shot jump-beach');
    assert.equal(await game.hook(r => r.scene()), 'title', "the beach's moments are listed");
    await game.run('ui cancel; shot jump-back; ui confirm; ui confirm');
    const dawn = await game.hook(r => [r.scene(), r.world.time.day, r.world.mage.area, r.world.step]);
    assert.deepEqual(dawn.slice(0, 3), ['play', 3, 'beach'], "the beach's first moment is a morning of day 3");
    await game.run('walk s 60; gold 5; pause; shot pause-dev; ui down; ui down; ui down; ui confirm');
    assert.deepEqual(await game.hook(r => [r.scene(), r.world.time.day, r.world.mage.area, r.world.step]), dawn, 'Start again is the same moment afresh');
    const goldBefore = await game.hook(r => r.world.progress.gold);
    await game.run('pause; ui up; ui confirm');
    assert.equal(await game.hook(r => r.overlays()), 2, 'the Cheats menu is open over the pause menu');
    // Gold +100 is the eighth cheat, after the ones for moments and the last minutes, the box a code is pasted in and the spell lab
    await game.run('shot cheats; ui down; ui down; ui down; ui down; ui down; ui down; ui down; ui confirm; ui cancel; ui cancel');
    assert.deepEqual(await game.hook(r => [r.overlays(), r.world.progress.gold]), [0, goldBefore + 100]);

    // the last minutes: what was played since that cheat is shown again, ends in the very same World, goes back a
    // jump, and the game goes on from there; closing it goes back to the game it was opened from
    await game.run('walk n 200; walk e 200');
    const [playedTo, playedWorld] = await game.hook(r => [r.world.step, JSON.stringify(r.world)] as const);
    await game.run('pause; ui up; ui confirm; ui down; ui down; ui confirm');
    assert.deepEqual(await game.hook(r => [r.scene(), r.film(0).at, r.film(0).of]), ['replay', 0, 400], 'the film holds what was played since the cheat');
    assert.equal(await game.hook(r => JSON.stringify(r.film(400).world)), playedWorld, 'it ends where the game stands');
    await game.run('shot replay; ui cancel');
    assert.deepEqual(await game.hook(r => [r.scene(), r.world.step]), ['play', playedTo]);
    await game.hook(r => { for (let i = r.overlays(); i > 0; i--) r.ui({ cancel: true }); });
    await game.run('pause; ui up; ui confirm; ui down; ui down; ui confirm');
    await game.hook(r => { r.film(400); });
    await game.run('ui left; ui down; ui down');
    const back = await game.hook(r => r.film(0).at);
    assert.equal(back, 103, 'five seconds back, and playing on for the three steps since');
    await game.run('ui confirm');
    assert.deepEqual(await game.hook(r => [r.scene(), r.world.step]), ['play', playedTo - 400 + back], 'the game goes on from there');
    await game.hook(r => { r.clearSave(); r.newGame(1); });
    await game.run(PAST_CARD);

    // the options menu opens from the pause menu, and a key chosen there is kept in the browser's storage
    await game.run('pause; ui down; ui confirm');
    assert.equal(await game.hook(r => r.overlays()), 2, 'the options menu is open over the pause menu');
    // the resolution is picked there too, and the stage behind the menu is drawn at it from the next frame
    const rows = (): Promise<number> => game.page.evaluate(() => new Promise<number>(ok => requestAnimationFrame(() => requestAnimationFrame(() => { ok(document.querySelector<HTMLCanvasElement>('#hd')?.height ?? 0); }))));
    const full = await rows();
    await game.run('ui left; ui down; ui down; ui down; ui left; ui left');
    assert.equal(await rows(), Math.round(full / 2));
    await game.run('ui right; ui right');
    assert.equal(await rows(), full);
    await game.run('ui down; ui down; ui down; ui down; ui down; shot options; ui confirm');
    await game.hook(r => r.ui({ keys: ['KeyT'] }));
    const kept = parseObj(await game.page.evaluate(() => localStorage.getItem('spellhaven.settings') ?? ''));
    assert.deepEqual([list(kept, 'keys.rune0'), num(kept, 'volume.master')], [['KeyT'], 0.9]);
    await game.run('ui cancel; ui cancel');
    assert.equal(await game.hook(r => r.overlays()), 0);
    await game.page.evaluate(() => localStorage.removeItem('spellhaven.settings'));
  });

  assert.deepEqual(game.errors, [], 'no page errors along the way');
  console.log('e2e ok');
} finally {
  await game.close();
}
