// One request as the quest log (requests.ts) and the request board (board.ts) both show it: who asks, the days it has
// left, their note, the ways to do it as icons, how far along it is and what it pays. Beside it, the pieces the two
// screens share. Icons and numbers wherever they say it as well as words.
import { assetImage } from '../../engine/assets';
import { cell, type Ctx } from '../../engine/gfx';
import type { Tag } from '../../game/effects';
import { ITEMS } from '../../game/data/items';
import { MONSTERS } from '../../game/data/monsters';
import type { Goal, RequestRow } from '../../game/data/requests';
import { TARGET_BOLT, TARGET_SPRAY } from '../../game/data/requestProps';
import { RUNES } from '../../game/data/runes';
import { villagerRow } from '../../game/data/villagers';
import { lastDay, requestProgress } from '../../game/requests';
import type { World } from '../../game/world';
import { must } from '../../must';
import { bar, fitSize, fitWrap, iconCentred, kitSprite, label, panel, uiFont, type Rect } from '../ui';

const font = (): string => uiFont(16);

/** The keycap with the key that presses a button, on the button's lower left corner (keyboard only). */
export function keycapAt(r: Rect, key: string): Rect {
  const w = key.length > 3 ? 30 : key.length > 1 ? 24 : 14;
  return { x: r.x - w + 6, y: r.y + r.h - 9, w, h: 12 };
}

/** How many days a request has left, today counted: 1 on its last day. */
export function daysLeft(world: World, row: RequestRow): number {
  const st = world.requests.byId[row.id];
  return st ? Math.max(1, lastDay(row, st) - world.time.day + 1) : 1;
}

const stateOf = (world: World, row: RequestRow): 'open' | 'done' | 'other' => {
  const st = must(world.requests.byId[row.id], `request ${row.id}`).status;
  return st === 'open' || st === 'done' ? st : 'other';
};
const faceBox = (side: Rect): Rect => ({ x: side.x + 8, y: side.y + 8, w: 36, h: 36 });
const wayY = (side: Rect): number => side.y + side.h - 56;

/** The pictures of one request, filling `side`. */
export function drawRequest(c: Ctx, world: World, row: RequestRow, side: Rect): void {
  const state = stateOf(world, row), open = state === 'open';
  // who asked: their face in the portrait frame (their south-facing standing frame, as the talk box has it)
  const face = faceBox(side);
  panel(c, 'portrait_frame_32', face);
  const who = villagerRow(row.from);
  if (who) {
    c.save(); c.beginPath(); c.rect(face.x + 3, face.y + 3, face.w - 6, face.h - 6); c.clip();
    cell(c, `${who.sprite}/idle.png`, 0, 0, 48, 48, face.x - 6, face.y - 1);
    c.restore();
  }
  // days left by the moon, or how it ended
  iconCentred(c, open ? 'icon_moon' : state === 'done' ? 'icon_seal' : 'icon_heart_empty', side.x + 60, side.y + 41, 2);
  if (!open) return;
  // the ways to do it, as runes and things to bring
  for (const t of wayLayout(c, questWays(row.goal), side.x + 10, wayY(side))) {
    if (t.kind === 'icon') iconCentred(c, t.name, t.x + t.w / 2, t.y + 10, t.scale);
    else if (t.kind === 'monster') cell(c, t.sprite, 0, 0, 48, 48, t.x, t.y - 2, 0.5);
  }
  // progress on a bar, the reward as icons
  const p = requestProgress(world, row.id), by = side.y + side.h - 22;
  bar(c, null, 'good', side.x - 3, by, p.of ? p.done / p.of : 0);
  drawReward(c, row, side.x + side.w - 10, by);
}

/** Its words. `corner` is how wide the button in the side's top right corner is, while the request is open: the title stays clear of it. */
export function drawRequestText(c: Ctx, world: World, row: RequestRow, side: Rect, corner: number): void {
  const open = stateOf(world, row) === 'open';
  const titleX = side.x + 52, titleW = side.x + side.w - (open && corner ? corner + 16 : 10) - titleX;
  label(c, row.title, titleX, side.y + 27, { size: fitSize(c, row.title, titleW, 24) });
  if (open) {
    const left = daysLeft(world, row);
    label(c, String(left), side.x + 72, side.y + 46, { color: left <= 1 ? 'hp' : 'text_muted' });
  }
  // the villager's note: what is asked, in their words
  const note = fitWrap(c, row.text, side.w - 20, 16, open ? 4 : 6, 13);
  note.lines.forEach((line, k) => label(c, line, side.x + 10, side.y + 66 + k * note.gap, { size: note.size, color: open ? 'text' : 'text_muted' }));
  if (!open) return;
  for (const t of wayLayout(c, questWays(row.goal), side.x + 10, wayY(side))) {
    if (t.kind === 'text') label(c, t.text, t.x, t.y + 15, { color: t.sep ? 'text_muted' : 'text', size: t.sep ? 20 : 16 });
  }
  const p = requestProgress(world, row.id), by = side.y + side.h - 22;
  label(c, `${p.done}/${p.of}`, side.x + 108, by + 10);
  drawRewardText(c, row, side.x + side.w - 10, by);
}

/** What a request pays, as icons that end at `right`; the numbers beside them are drawRewardText's. */
export function drawReward(c: Ctx, row: RequestRow, right: number, y: number): void {
  for (const t of rewardLayout(c, row, right, y)) if (t.kind === 'icon') iconCentred(c, t.name, t.x + t.w / 2, y + 5, 2);
}
export function drawRewardText(c: Ctx, row: RequestRow, right: number, y: number): void {
  for (const t of rewardLayout(c, row, right, y)) if (t.kind === 'text') label(c, t.text, t.x, y + 10);
}

// --- the ways to do a request, as icons -----------------------------------------------------------------------

/** One thing a way to do a request asks for: a rune cast (n times), a thing brought (n of them) or a monster beaten. */
export type WayPart = { kind: 'icon'; name: string; scale: number; n: number } | { kind: 'monster'; sprite: string; n: number };

const runeIcon = (tag: Tag): string[] => {
  // healing is the spell of water and earth; the other tags are a rune's own
  if (tag === 'heal') return ['rune_tide_20', 'rune_root_20'];
  const rune = RUNES.find(r => r.tag === tag);
  return rune ? [`${rune.icon}_20`] : [];
};
const runes = (tag: Tag, n = 1): WayPart[] => runeIcon(tag).map(name => ({ kind: 'icon', name, scale: 1, n }));

/**
 * The ways to do a request, read from its goal: each way is a list of parts done together. 'any' gives a way for each
 * of its choices; 'all' gives one way with every part, the same part asked several times counted once with its number
 * (six plots watered: water x6). A prop's stage shows the tag that usually gets it there, if the goal names one.
 */
export function questWays(goal: Goal): WayPart[][] {
  switch (goal.kind) {
    case 'tag': return [runes(goal.tag, goal.count ?? 1)];
    case 'items': { const item = ITEMS.find(i => i.id === goal.item); return item ? [[{ kind: 'icon', name: item.icon, scale: 2, n: goal.count }]] : []; }
    case 'defeat': { const m = MONSTERS.find(x => x.id === goal.monster); return m ? [[{ kind: 'monster', sprite: m.sprite, n: goal.count }]] : []; }
    case 'push': return [runes('wind')];
    // (a target of Old Fen's asks for a shape)
    case 'deed': return goal.deed === TARGET_BOLT || goal.deed === TARGET_SPRAY ? [[{ kind: 'icon', name: goal.deed === TARGET_BOLT ? 'shape_bolt' : 'shape_spray', scale: 1, n: 1 }]]
      : goal.deed.startsWith('ward') ? [[{ kind: 'icon', name: 'icon_ward_barrier', scale: 2, n: 1 }]] : [];
    case 'stage': return goal.by ? [runes(goal.by)] : [];
    case 'quench': return [runes('water')];
    case 'tide': return [runes('earth')];
    case 'any': return goal.of.flatMap(questWays).filter(w => w.length > 0);
    case 'all': {
      const parts: WayPart[] = [];
      for (const part of goal.of.flatMap(g => questWays(g)[0] ?? [])) {
        const same = parts.find(p => p.kind === part.kind && (p.kind === 'icon' && part.kind === 'icon' ? p.name === part.name : p.kind === 'monster' && part.kind === 'monster' && p.sprite === part.sprite));
        if (same) same.n += part.n; else parts.push({ ...part });
      }
      return parts.length ? [parts] : [];
    }
  }
}

type Placed = { x: number; y: number; w: number } & (
  | { kind: 'icon'; name: string; scale: number } | { kind: 'monster'; sprite: string } | { kind: 'text'; text: string; sep: boolean });

/** The ways laid out in a row from (x, y): "/" between ways, "+" between the parts of one, "×n" after a part asked n times. */
function wayLayout(c: Ctx, ways: WayPart[][], x: number, y: number): Placed[] {
  const out: Placed[] = [];
  const text = (t: string, sep: boolean): void => {
    c.font = uiFont(sep ? 20 : 16);
    const w = c.measureText(t).width;
    out.push({ kind: 'text', text: t, sep, x: x + (sep ? 2 : 0), y, w }); x += w + (sep ? 8 : 4);
  };
  ways.forEach((way, i) => {
    if (i > 0) text('/', true);
    way.forEach((p, j) => {
      if (j > 0) text('+', true);
      if (p.kind === 'icon') {
        const img = assetImage(kitSprite(p.name)), w = (img?.width ?? 10) * p.scale;
        out.push({ kind: 'icon', name: p.name, scale: p.scale, x, y, w }); x += w + 2;
      } else { out.push({ kind: 'monster', sprite: p.sprite, x, y, w: 24 }); x += 26; }
      if (p.n > 1) text(`×${p.n}`, false); else x += 2;
    });
  });
  return out;
}

/** The reward as icons with numbers, laid out leftward from `right`: gold, the things given, and hearts with the villager. */
function rewardLayout(c: Ctx, row: RequestRow, right: number, y: number): Placed[] {
  const parts: Array<[string, string]> = [];
  if (row.reward.gold) parts.push(['icon_coin', String(row.reward.gold)]);
  for (const i of row.reward.items ?? []) parts.push([ITEMS.find(x => x.id === i.item)?.icon ?? 'icon_seal', String(i.count)]);
  if (row.hearts >= 1) parts.push(['icon_heart', `+${Math.floor(row.hearts)}`]);
  const out: Placed[] = [];
  c.font = font();
  let x = right;
  for (const [name, n] of parts.reverse()) {
    const tw = c.measureText(n).width;
    x -= tw; out.push({ kind: 'text', text: n, sep: false, x, y, w: tw });
    const img = assetImage(kitSprite(name)), w = (img?.width ?? 8) * 2;
    x -= w + 3; out.push({ kind: 'icon', name, scale: 2, x, y, w });
    x -= 8;
  }
  return out;
}
