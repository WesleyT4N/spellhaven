// The player's settings: default keys, rebinding and its swaps, what survives storage, and the options menu's
// layout and the way its selection moves. Runs in Node, where storage is kept in memory.
import assert from 'node:assert/strict';
import { setView, view, H } from '../src/engine/gfx';
import { NO_UI } from '../src/scenes/controls';
import { OptionsOverlay, optionsLayout, optionsMove } from '../src/scenes/overlays/options';
import { ACTIONS, FIXED_KEYS, actionOf, defaultKeys, hintFor, keyLabel, keysFor, parseSettings, SLOT_KEYS, slotKeyFree, rebind, reloadSettings, resetKeys, setVolume, settings, walkHint } from '../src/scenes/settings';

const unique = (): void => {
  const all = ACTIONS.flatMap(a => [...keysFor(a.id)]);
  assert.equal(new Set(all).size, all.length, 'no key is on two actions');
  for (const a of ACTIONS) assert.ok(keysFor(a.id).length > 0, `${a.id} has a key`);
};

// the defaults: runes under the right hand, cast and use below them, and nothing on a fixed key
unique();
assert.deepEqual((['rune0', 'rune1', 'rune2', 'rune3', 'cast', 'interact'] as const).map(hintFor), ['U', 'I', 'O', 'P', 'K', 'J']);
assert.equal(walkHint(), 'WASD');
// the hotbar: Q and E step along it, the quick items sit under them, and the number row takes a slot unless the player gave that number away
assert.deepEqual((['barLast', 'barNext', 'quick0', 'quick1'] as const).map(hintFor), ['Q', 'E', 'Z', 'X']);
assert.ok(SLOT_KEYS.every((_, i) => slotKeyFree(i)));
assert.ok(rebind('bag', 'Digit2'));
assert.deepEqual(SLOT_KEYS.map((_, i) => slotKeyFree(i)), [true, false, true, true, true, true]);
assert.ok(rebind('bag', 'KeyB'));
for (const k of FIXED_KEYS) assert.equal(actionOf(k), null);

// a free key replaces every key the action had
assert.ok(rebind('cast', 'KeyT'));
assert.deepEqual(keysFor('cast'), ['KeyT']);
assert.equal(actionOf('Space'), null, 'the second cast key went with the first');
// a key another action holds: the two swap when that leaves the other with none
assert.ok(rebind('rune0', 'KeyI'));
assert.deepEqual([keysFor('rune0'), keysFor('rune1')], [['KeyI'], ['KeyU']]);
// one that has a spare just loses the key
assert.ok(rebind('rune2', 'ArrowUp'));
assert.deepEqual([keysFor('rune2'), keysFor('up')], [['ArrowUp'], ['KeyW']]);
// the key it already has changes nothing, and a fixed key is refused
assert.ok(rebind('rune2', 'ArrowUp'));
assert.ok(!rebind('bag', 'Escape'));
assert.deepEqual(keysFor('bag'), ['KeyB']);
unique();

// settings are kept: reading storage again gives the same keys and volumes
setVolume('music', 0.34);
assert.equal(settings().volume.music, 0.3, 'volumes move in tenths');
setVolume('sfx', -2);
assert.equal(settings().volume.sfx, 0);
const before = JSON.stringify(settings());
assert.equal(JSON.stringify(reloadSettings()), before);
resetKeys();
assert.deepEqual(settings().keys, defaultKeys());
assert.equal(settings().volume.music, 0.3, 'the default keys button leaves the volumes alone');

// stored text that is broken, partial or self-contradicting still gives every action a key and no key twice
assert.deepEqual(parseSettings('not json'), parseSettings(null));
const odd = parseSettings(JSON.stringify({ keys: { cast: ['KeyU'], bag: ['KeyU', 'Escape'], up: 'KeyZ', rune1: [] }, volume: { master: 7, music: 'loud' } }));
assert.deepEqual(odd.keys.cast, ['KeyU']);
assert.deepEqual(odd.keys.bag, ['KeyB'], 'a key taken twice or fixed is dropped, and the default comes back');
assert.deepEqual(odd.keys.rune0, [], 'its only default key was given away');
assert.deepEqual(odd.volume, { master: 1, music: 1, sfx: 1 });
assert.deepEqual([keyLabel('KeyQ'), keyLabel('Digit4'), keyLabel('ShiftRight'), keyLabel('Semicolon'), keyLabel(undefined)], ['Q', '4', 'Shift', ';', '-']);

// the menu fits every screen shape, and every item can be reached with the direction keys from the first
for (const aspect of [4 / 3, 16 / 9, 21 / 9]) {
  setView(aspect);
  for (const keys of [true, false]) {
    const { box, items } = optionsLayout(keys);
    assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.w <= view.w && box.y + box.h <= H, 'the panel is on screen');
    for (const it of items) assert.ok(it.rect.x >= box.x && it.rect.y >= box.y && it.rect.x + it.rect.w <= box.x + box.w && it.rect.y + it.rect.h <= box.y + box.h);
    const seen = new Set([0]), todo = [0];
    while (todo.length) {
      const i = todo.pop()!;
      for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) { const j = optionsMove(items, i, dx, dy); if (!seen.has(j)) { seen.add(j); todo.push(j); } }
    }
    assert.equal(seen.size, items.length, 'every item is reachable');
    assert.equal(items.filter(i => i.kind === 'key').length, keys ? ACTIONS.length : 0);
  }
}

// the HD-2D row sits under the volumes and turns the lit stage on and off
{
  const m = new OptionsOverlay(), before = settings().hd;
  for (let i = 0; i < 3; i++) m.update({ ...NO_UI, down: true });
  m.update({ ...NO_UI, confirm: true });
  assert.equal(settings().hd, !before, 'confirm on the HD-2D row flips it');
  m.update({ ...NO_UI, confirm: true });
  assert.equal(settings().hd, before);
}

// through the menu: down to the fire rune, confirm, press a key; Esc while it waits leaves the key alone
const menu = new OptionsOverlay();
const ui = (o: object) => menu.update({ ...NO_UI, ...o });
ui({ right: true }); // on a slider, left and right turn it
ui({ left: true }); ui({ left: true });
assert.equal(settings().volume.master, 0.8, 'it stops at full');
for (let i = 0; i < 8; i++) ui({ down: true });
ui({ confirm: true });
assert.ok(menu.capturing());
assert.equal(ui({ cancel: true, keys: ['Escape'] }), undefined, 'Esc does not shut the menu while it waits');
assert.ok(!menu.capturing());
assert.deepEqual(keysFor('rune0'), ['KeyU']);
ui({ confirm: true });
ui({ keys: ['Digit1'] });
assert.deepEqual(keysFor('rune0'), ['Digit1']);
assert.equal(ui({ cancel: true }), 'close');
resetKeys();

console.log('settings ok');
