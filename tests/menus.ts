// Which menu each key opens and which key shuts which menu (src/scenes/menus.ts), without a screen: the routing
// table itself, and the Menus class on a real stack with stand-in overlays.
import assert from 'node:assert/strict';
import { menuKey, Menus, type MenuId, type MenuKeys } from '../src/scenes/menus';
import { OverlayStack, type Overlay } from '../src/scenes/overlays/overlay';

const NONE: MenuKeys = { pause: false, bag: false, grimoire: false, requests: false, craft: false };
const key = (k: keyof MenuKeys): MenuKeys => ({ ...NONE, [k]: true });
const ALL: MenuId[] = ['pause', 'bag', 'craft', 'grimoire', 'requests', 'board', 'store', 'bench'];

// nothing open: each key opens its own menu, and the craft key only once there is something to make
assert.deepEqual(menuKey(key('pause'), null, false), { open: 'pause' });
assert.deepEqual(menuKey(key('bag'), null, false), { open: 'bag' });
assert.deepEqual(menuKey(key('grimoire'), null, false), { open: 'grimoire' });
assert.deepEqual(menuKey(key('requests'), null, false), { open: 'requests' });
assert.equal(menuKey(key('craft'), null, false), null, 'nothing to make yet');
assert.deepEqual(menuKey(key('craft'), null, true), { open: 'craft' });
assert.equal(menuKey(NONE, null, true), null);
// two at once: pause wins, then the bag
assert.deepEqual(menuKey({ ...NONE, pause: true, bag: true, grimoire: true }, null, true), { open: 'pause' });
assert.deepEqual(menuKey({ ...NONE, bag: true, craft: true }, null, true), { open: 'bag' });

// a menu open: only its own key shuts it, the requests key opens the log over the board, and nothing else is routed
const own: Partial<Record<MenuId, keyof MenuKeys>> = { bag: 'bag', craft: 'bag', grimoire: 'grimoire', requests: 'requests' };
for (const top of ALL) for (const k of ['pause', 'bag', 'grimoire', 'requests', 'craft'] as const) {
  const want = own[top] === k ? 'close' : top === 'board' && k === 'requests' ? { open: 'requests' } : null;
  assert.deepEqual(menuKey(key(k), top, true), want, `${k} with ${top} open`);
}
// an overlay that is not a menu (the talk box, a story card) takes no menu key
for (const k of ['pause', 'bag', 'grimoire', 'requests', 'craft'] as const) assert.equal(menuKey(key(k), 'other', true), null);

// the Menus class: opens by name, knows what is on top, and sounds once per menu opened over the game
{
  const stack = new OverlayStack(), built: MenuId[] = [];
  let sounds = 0;
  const overlay = (): Overlay => ({ update: () => {}, draw: () => {} });
  const make = (id: MenuId) => (): Overlay => { built.push(id); return overlay(); };
  const builders: Record<MenuId, () => Overlay> = {
    pause: make('pause'), bag: make('bag'), craft: make('craft'), grimoire: make('grimoire'), requests: make('requests'),
    board: make('board'), store: make('store'), bench: make('bench'), orders: make('orders'),
  };
  const menus = new Menus(stack, builders, () => { sounds++; });
  assert.equal(menus.top, null);
  assert.equal(menus.keys(NONE, true), false);
  assert.equal(menus.keys(key('bag'), true), true);
  assert.deepEqual([menus.top, stack.count, sounds], ['bag', 1, 1]);
  assert.equal(menus.keys(key('grimoire'), true), false, 'another menu\'s key is the open menu\'s business');
  assert.equal(menus.keys(key('bag'), true), true);
  assert.deepEqual([menus.top, stack.count, sounds], [null, 0, 1], 'its own key shut it, without the opening sound');
  // the board is opened by using it; the requests key puts the log on top, quietly, and shuts the log again
  menus.open('board');
  assert.deepEqual([menus.top, sounds], ['board', 2]);
  assert.equal(menus.keys(key('requests'), true), true);
  assert.deepEqual([menus.top, stack.count, sounds], ['requests', 2, 2]);
  assert.equal(menus.keys(key('requests'), true), true);
  assert.deepEqual([menus.top, stack.count], ['board', 1]);
  // something that is not a menu on top
  stack.push(overlay());
  assert.equal(menus.top, 'other');
  assert.equal(menus.keys(key('requests'), true), false);
  assert.deepEqual(built, ['bag', 'board', 'requests']);
}

console.log('menus ok');
