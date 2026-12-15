// Which menu each key opens, and which key shuts which menu. The play scene owns the stack of overlays and says
// how each menu is built; this file is the one place that knows the routing, so adding a menu is a row in the
// play scene's builders and a line in menuKey, and tests/menus.ts checks the routing in Node.
//
// Only menus the player opens are named here. The talk box, the story cards and the day's summary are pushed by
// the play scene in answer to events, take no menu key, and count as 'other'.
import type { Overlay, OverlayStack } from './overlays/overlay';

/** The menus a key or a use opens. `craft` is the bag on its Craft tab; `requests` is the request log. */
export type MenuId = 'pause' | 'bag' | 'craft' | 'grimoire' | 'requests' | 'board' | 'store' | 'bench' | 'orders';

/** This step's menu keys (the Controls' own fields). */
export interface MenuKeys { pause: boolean; bag: boolean; grimoire?: boolean; requests?: boolean; craft?: boolean }

/**
 * What this step's menu keys do. `top` is the menu on top of the stack, 'other' for an overlay that is not a
 * menu, or null with nothing open.
 *  - Nothing open: a key opens its menu (the craft key only once there is something to make).
 *  - A menu open: its own key shuts it (the bag key shuts either tab of the bag), and from the request board the
 *    requests key opens the log on top. Anything else is the open menu's own business (null).
 */
export function menuKey(keys: MenuKeys, top: MenuId | 'other' | null, canCraft: boolean): { open: MenuId } | 'close' | null {
  if (top === null) {
    if (keys.pause) return { open: 'pause' };
    if (keys.bag) return { open: 'bag' };
    if (keys.grimoire) return { open: 'grimoire' };
    if (keys.requests) return { open: 'requests' };
    if (keys.craft && canCraft) return { open: 'craft' };
    return null;
  }
  if (keys.bag && (top === 'bag' || top === 'craft')) return 'close';
  if (keys.grimoire && top === 'grimoire') return 'close';
  if (keys.requests && top === 'requests') return 'close';
  if (keys.requests && top === 'board') return { open: 'requests' };
  return null;
}

/** The play scene's menus: opens one by name on the stack and remembers which menu each overlay is. */
export class Menus {
  private ids = new WeakMap<Overlay, MenuId>();

  /** `build` makes each menu's overlay; `opened` is told when one opens over the game (the sound). */
  constructor(private stack: OverlayStack, private build: Record<MenuId, () => Overlay>, private opened: () => void) {}

  /** The menu on top, 'other' for an overlay that is not one of these, null with nothing open. */
  get top(): MenuId | 'other' | null {
    const o = this.stack.top;
    return o ? this.ids.get(o) ?? 'other' : null;
  }

  /** Open a menu. `quiet` is for one opened from inside another, where the menu sounds are already playing. */
  open(id: MenuId, quiet = false): void {
    const o = this.build[id]();
    this.ids.set(o, id);
    this.stack.push(o);
    if (!quiet) this.opened();
  }

  /** Act on this step's menu keys. True when a key was used, so the step goes no further with them. */
  keys(keys: MenuKeys, canCraft: boolean): boolean {
    const todo = menuKey(keys, this.top, canCraft), inMenu = this.stack.open;
    if (todo === null) return false;
    if (todo === 'close') this.stack.pop(); else this.open(todo.open, inMenu);
    return true;
  }
}
