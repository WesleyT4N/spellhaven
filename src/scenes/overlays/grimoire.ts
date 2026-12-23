// The grimoire, a book with two pages. Spells: a row for each combination of runes and a column for each shape, with
// what each spell he has cast costs, and the hints he has been given for the ones he has not. Skills: the skill tree
// (data/skills.ts) as tiles joined by paths, and beside it the chosen skill and the button that learns it. A learned
// skill is lit with a green check, and a wooden path joins it to the learned skills round it; one he can learn next is
// a dark tile, and one still out of reach a faded shape at the end of a dotted line. The gold stones under a skill are
// the points it costs. It only asks: learning is a `learn` act handed to the play scene, and skills.ts decides.
// Opened with G; Esc, G again, the X or a tap outside shuts it. The craft key, or left from the tree's left edge, turns the page.
// Its height follows the spell table: 14 rows and the shapes' heading fit the 384 pixel screen with 20 to spare.
import { H, view, type Ctx } from '../../engine/gfx';
import { BRANCHES, SKILLS, TWIN_RUNES, type SkillRow } from '../../game/data/skills';
import { RUNES } from '../../game/data/runes';
import { everySpell, SHAPES, SPELLS, spellFor, wordOf, type ShapeId } from '../../game/data/spells';
import type { Act } from '../../game/intent';
import { levelOf, skillPoints } from '../../game/progress';
import { hasSkill, learnBlock, manaCost, skillRow } from '../../game/skills';
import type { World } from '../../game/world';
import type { UiInput } from '../controls';
import { fitSize, fitWrap, iconCentred, icon, inRect, kitColor, label, lineH, panel, shapeCentred, type Rect } from '../ui';
import type { Overlay } from './overlay';
import { dim, keycap, keycapText, tappedOutside } from '../menu';
import { feelNow, feelThrough } from '../menuFeel';
import { hintFor } from '../settings';
import { must } from '../../must';

const ROW_H = 20, TOP = 36;
/** The tree: a tile's size, the root's middle from the panel's corner, how far down each tier and across each branch is, and how far from its branch's middle a skill of a pair stands. */
const TILE = 36, ROOT = { x: 164, y: 64 }, TIER_H = 59, BRANCH_W = 108, PAIR = 24;
/** How long the path to a skill just learned takes to grow, in milliseconds. */
const GROW_MS = 450;
type Spot = readonly [x: number, y: number];
/** The shapes' heading over the spell table, and where each shape's column starts. */
const HEAD = 14, SHAPE_X = 150, SHAPE_W = 46;
/** How tall the panel is, in game pixels. tests/runes.ts holds it inside the screen. */
export const grimoireHeight = (): number => TOP + HEAD + SPELLS.length * ROW_H + 34;
const iconOf = (rune: string): string => `${RUNES.find(r => r.id === rune)?.icon ?? 'rune_empty'}_20`;

export type GrimoirePage = 'spells' | 'skills';
const PAGES: ReadonlyArray<{ id: GrimoirePage; name: string }> = [{ id: 'spells', name: 'Spells' }, { id: 'skills', name: 'Skills' }];

/** The turns a path takes from the foot of one tile to the head of another below it. */
function pathOf(from: Rect, to: Rect): Spot[] {
  const x0 = from.x + TILE / 2, x1 = to.x + TILE / 2, y0 = from.y + TILE, y1 = to.y, mid = Math.round((y0 + y1) / 2);
  return x0 === x1 ? [[x0, y0], [x1, y1]] : [[x0, y0], [x0, mid], [x1, mid], [x1, y1]];
}
/** The straight pieces of a path, each a rectangle `width` thick, up to a share of its length. Pieces overlap at a turn, so the corner is filled. */
function piecesOf(path: readonly Spot[], width: number, share = 1): Rect[] {
  const legs = path.slice(1).map((to, i) => ({ from: path[i] ?? to, to }));
  const long = ({ from, to }: { from: Spot; to: Spot }): number => Math.abs(to[0] - from[0]) + Math.abs(to[1] - from[1]);
  let left = legs.reduce((n, l) => n + long(l), 0) * share;
  const out: Rect[] = [], half = width / 2;
  legs.forEach((leg, i) => {
    if (left <= 0) return;
    const { from, to } = leg, k = Math.min(1, left / long(leg));
    left -= long(leg);
    const x = Math.round(from[0] + (to[0] - from[0]) * k), y = Math.round(from[1] + (to[1] - from[1]) * k);
    // a leg across reaches past its turns by half the path's width; one down stops where it ends
    if (from[1] === to[1]) out.push({ x: Math.min(from[0], x) - half, y: y - half, w: Math.abs(x - from[0]) + width, h: width });
    else out.push({ x: x - half, y: from[1] - (i > 0 ? half : 0), w: width, h: y - from[1] + (i > 0 ? half : 0) });
  });
  return out;
}
const fill = (c: Ctx, color: string, r: Rect): void => { c.fillStyle = kitColor(color); c.fillRect(r.x, r.y, r.w, r.h); };

export class GrimoireOverlay implements Overlay {
  page: GrimoirePage;
  /** The skill chosen on the skills page. */
  chosen = TWIN_RUNES;
  /** The skills seen learned so far, and the one the page has just seen learned: its path grows from then. */
  private had: Set<string>;
  private grown: { id: string; born: number } | null = null;

  constructor(private world: World, private act: (a: Act) => void = () => {}, page: GrimoirePage = 'spells') {
    this.page = page;
    this.had = new Set(world.progress.skills);
  }

  private box(): Rect {
    const w = Math.min(480, view.w - 24), h = grimoireHeight();
    return { x: Math.round((view.w - w) / 2), y: Math.round((H - h) / 2), w, h };
  }
  private tabBox(i: number): Rect { const b = this.box(); return { x: b.x + 14 + i * 78, y: b.y + 9, w: 74, h: 24 }; }
  private closeBox(): Rect { const b = this.box(); return { x: b.x + b.w - 40, y: b.y + 9, w: 28, h: 24 }; }
  private side(): Rect { const b = this.box(); return { x: b.x + b.w - 144, y: b.y + 50, w: 130, h: b.h - 68 }; }
  private learnButton(): Rect { const s = this.side(); return { x: s.x + 10, y: s.y + s.h - 44, w: s.w - 20, h: 34 }; }
  /** Where a skill's tile sits: the root over the middle branch, each branch a column under it, a tier's two skills side by side. */
  node(row: SkillRow): Rect {
    const b = this.box(), col = row.branch === null ? 1 : BRANCHES.findIndex(br => br.id === row.branch);
    const x = ROOT.x + (col - 1) * BRANCH_W + (row.side === 'left' ? -PAIR : row.side === 'right' ? PAIR : 0);
    return { x: b.x + x - TILE / 2, y: b.y + ROOT.y + row.tier * TIER_H - TILE / 2, w: TILE, h: TILE };
  }
  /** Where a tap picks a skill: its tile, a little taller for the stones under it. */
  private touchBox(row: SkillRow): Rect { const n = this.node(row); return { x: n.x - 5, y: n.y - 7, w: TILE + 10, h: TILE + 14 }; }

  private turn(page: GrimoirePage): void { if (page !== this.page) { this.page = page; this.chosen = TWIN_RUNES; } }
  private learn(): void { if (!learnBlock(this.world, this.chosen)) this.act({ kind: 'learn', skill: this.chosen }); }

  /** Move round the tree: up and down to the nearest skill of the next tier on the branch (the root is over every branch), left and right to the next one on the tier. */
  private move(ui: UiInput): void {
    const at = skillRow(this.chosen) ?? must(skillRow(TWIN_RUNES), 'the root skill'), x = this.node(at).x;
    const away = (s: SkillRow): number => Math.abs(this.node(s).x - x);
    const nearest = (rows: SkillRow[]): SkillRow | undefined => rows.reduce<SkillRow | undefined>((best, s) => (best && away(best) <= away(s) ? best : s), undefined);
    let next: SkillRow | undefined;
    if (ui.up || ui.down) next = nearest(SKILLS.filter(s => s.tier === at.tier + (ui.up ? -1 : 1) && (!s.branch || !at.branch || s.branch === at.branch)));
    else if (ui.left || ui.right) {
      next = nearest(SKILLS.filter(s => s.tier === at.tier && (ui.left ? this.node(s).x < x : this.node(s).x > x)));
      // left from the tree's left edge, or from the root, turns back to the spells
      if (!next && ui.left) { this.turn('spells'); return; }
    }
    if (next) this.chosen = next.id;
  }

  update(ui: UiInput): 'close' | void {
    if (ui.cancel || (ui.tap && inRect(ui.tap, this.closeBox())) || tappedOutside(ui, this.box())) return 'close';
    if (ui.tab) { this.turn(this.page === 'spells' ? 'skills' : 'spells'); return; }
    const tap = ui.tap;
    if (tap) {
      const tab = PAGES.findIndex((_, i) => inRect(tap, this.tabBox(i)));
      if (tab >= 0) { this.turn(must(PAGES[tab], 'a page').id); return; }
    }
    if (this.page === 'spells') {
      if (ui.right) this.turn('skills');
      else if (ui.confirm) return 'close';
      return;
    }
    this.move(ui);
    if (ui.confirm) this.learn();
    if (tap) {
      if (inRect(tap, this.learnButton())) this.learn();
      else for (const s of SKILLS) if (inRect(tap, this.touchBox(s))) this.chosen = s.id;
    }
  }

  draw(c: Ctx): void {
    dim(c);
    const b = this.box();
    panel(c, 'panel_parchment', b);
    PAGES.forEach((p, i) => panel(c, p.id === this.page ? 'button_primary' : 'button_secondary', this.tabBox(i)));
    const close = this.closeBox();
    panel(c, 'button_secondary', close);
    keycap(c, close, 'Esc');
    const other = this.tabBox(this.page === 'spells' ? 1 : 0);
    keycap(c, other, hintFor('craft'));
    icon(c, 'skill_point', b.x + b.w - 92, b.y + 17);
    if (this.page === 'spells') this.drawSpells(c);
    else this.drawSkills(c);
  }

  private drawSpells(c: Ctx): void {
    const b = this.box(), s = this.world.spells;
    SPELLS.forEach((spell, i) => {
      const y = b.y + TOP + HEAD + i * ROW_H;
      const known = SHAPES.some(sh => s.known.includes(spellFor(spell.runes, sh.id)?.id ?? ''));
      for (let k = 0; k < 2; k++) {
        const rune = spell.runes[k];
        if (known && !rune) continue;
        icon(c, known && rune ? iconOf(rune) : 'rune_empty_20', b.x + 18 + k * 22, y);
      }
    });
  }

  /** How far the path to a skill has grown: all the way, but for the one just learned. */
  private growth(id: string): number { return this.grown?.id === id ? feelThrough(this.grown.born, GROW_MS) : 1; }

  private drawSkills(c: Ctx): void {
    const w = this.world;
    for (const id of w.progress.skills) if (!this.had.has(id)) { this.had.add(id); this.grown = { id, born: feelNow() }; }
    // every way from a skill to one it opens: a dotted line, or a wooden path once both are learned
    const ways = SKILLS.flatMap(s => s.needs.map(id => {
      const above = must(skillRow(id), 'the skill above');
      return { path: pathOf(this.node(above), this.node(s)), share: Math.min(this.growth(s.id), this.growth(id)), walked: hasSkill(w, s.id) && hasSkill(w, id) };
    }));
    for (const way of ways) if (!way.walked || way.share < 1) this.dots(c, way.path);
    const walked = ways.filter(way => way.walked);
    // edge first and wood after, for all of them, so paths that meet run into each other
    for (const [color, width] of [['bark', 10], ['wood', 6]] as const) for (const way of walked) for (const r of piecesOf(way.path, width, way.share)) fill(c, color, r);
    for (const way of walked) for (const r of piecesOf(way.path, 2, way.share)) fill(c, 'wood_light', { ...r, x: r.x - 1, y: r.y - 1 });
    for (const s of SKILLS) this.drawTile(c, s);
    const side = this.side(), row = must(skillRow(this.chosen), 'the chosen skill'), mid = side.x + side.w / 2;
    panel(c, 'panel_parchment_flat', side);
    iconCentred(c, row.icon, mid, side.y + 42, 2);
    const button = this.learnButton(), block = learnBlock(w, row.id);
    if (block === 'done') { iconCentred(c, 'skill_check', mid, button.y + 16, 1); return; }
    // the button shows what the skill costs, and is faded while it cannot be learned
    if (block) c.globalAlpha = 0.55;
    panel(c, block ? 'button_secondary' : 'button_primary', button);
    for (let i = 0; i < row.cost; i++) iconCentred(c, 'skill_point', mid + 18 - (row.cost - 1) * 6 + 6 + i * 11, button.y + 17);
    c.globalAlpha = 1;
    if (!block) keycap(c, button, hintFor('interact'));
  }

  private dots(c: Ctx, path: readonly Spot[]): void {
    for (const r of piecesOf(path, 2)) {
      const across = r.w > r.h, length = across ? r.w : r.h;
      for (let d = 2; d < length; d += 8) fill(c, 'faded', across ? { x: r.x + d, y: r.y, w: 3, h: 2 } : { x: r.x, y: r.y + d, w: 2, h: 3 });
    }
  }

  private drawTile(c: Ctx, s: SkillRow): void {
    const n = this.node(s), x = n.x + TILE / 2, y = n.y + TILE / 2, has = hasSkill(this.world, s.id), block = learnBlock(this.world, s.id);
    if (s.id === this.chosen) panel(c, 'select_ring_cream', { x: n.x - 4, y: n.y - 4, w: TILE + 8, h: TILE + 8 });
    if (has && this.growth(s.id) >= 1) {
      panel(c, 'slot_36_lit', n);
      iconCentred(c, s.icon, x, y);
      iconCentred(c, 'skill_check', n.x + TILE - 2, n.y + 3);
      return;
    }
    // out of reach until a skill above it is learned; until he has the points too, it is only dimmed
    if (block === 'locked') {
      panel(c, 'slot_36_pale', n);
      c.globalAlpha = 0.35;
      shapeCentred(c, s.icon, x, y, 'wood_shade');
    } else {
      panel(c, 'slot_36', n);
      c.globalAlpha = block === 'points' ? 0.45 : 0.75;
      iconCentred(c, s.icon, x, y);
    }
    c.globalAlpha = 1;
    if (!has) for (let i = 0; i < s.cost; i++) iconCentred(c, 'skill_point', x + (i - (s.cost - 1) / 2) * 11, n.y + TILE);
  }

  drawText(c: Ctx): void {
    const b = this.box(), w = this.world, close = this.closeBox();
    PAGES.forEach((p, i) => {
      const t = this.tabBox(i);
      label(c, p.name, t.x + t.w / 2, t.y + 16, { align: 'center', color: p.id === this.page ? 'cream' : 'text' });
    });
    keycapText(c, this.tabBox(this.page === 'spells' ? 1 : 0), hintFor('craft'));
    label(c, 'X', close.x + close.w / 2, close.y + 17, { size: 20, align: 'center', color: 'cream', outline: true });
    keycapText(c, close, 'Esc');
    // his level, and the points he has to spend beside their gold stone
    label(c, `Level ${levelOf(w.progress.xp)}`, b.x + b.w - 104, b.y + 26, { align: 'right', color: 'text_muted' });
    label(c, String(skillPoints(w.progress)), b.x + b.w - 80, b.y + 26);
    if (this.page === 'spells') this.drawSpellText(c);
    else this.drawSkillText(c);
  }

  private drawSpellText(c: Ctx): void {
    const b = this.box(), s = this.world.spells;
    // a shape he has not learned yet (lessons.ts) is a faint heading over an empty column
    const learned = (shape: ShapeId): boolean => s.shapes.includes(shape);
    SHAPES.forEach((shape, k) => {
      c.globalAlpha = learned(shape.id) ? 1 : 0.4;
      label(c, shape.name, b.x + SHAPE_X + k * SHAPE_W, b.y + TOP + 10, { size: 12, color: 'text_muted' });
      c.globalAlpha = 1;
    });
    SPELLS.forEach((spell, i) => {
      const y = b.y + TOP + HEAD + i * ROW_H + 15;
      // the combination's name once he has cast it in any shape: the named spell's own, or the word it goes by in the others
      const found = SHAPES.map(sh => spellFor(spell.runes, sh.id)).filter(f => f && s.known.includes(f.id));
      const name = s.known.includes(spell.id) ? spell.name : found.length ? wordOf(spell.id) : '? ? ?';
      label(c, name, b.x + 68, y, { size: fitSize(c, name, SHAPE_X - 68 - 5, 16), color: found.length ? 'text' : 'text_muted' });
      // each shape: its mana once cast, a dash until then
      SHAPES.forEach((shape, k) => {
        const row = spellFor(spell.runes, shape.id), known = !!row && s.known.includes(row.id);
        if (!learned(shape.id)) return;
        label(c, known && row ? String(manaCost(this.world, row.mana)) : '-', b.x + SHAPE_X + k * SHAPE_W, y, { size: 12, color: known ? 'text' : 'text_muted' });
      });
      // a hint he has been given, after the shapes, on two lines when it is long
      if (s.hinted.includes(spell.id) && !s.known.includes(spell.id)) {
        const x = b.x + SHAPE_X + SHAPES.length * SHAPE_W;
        const { lines, size } = fitWrap(c, `"${spell.hint}"`, b.x + b.w - 18 - x, 12, 2);
        lines.forEach((l, j) => label(c, l, x, y + (lines.length > 1 ? j * 9 - 5 : 0), { size, color: 'text_muted' }));
      }
    });
    label(c, `${s.known.length} of ${everySpell().length} spells found.`, b.x + 18, b.y + b.h - 17, { size: 12, color: 'text_muted' });
  }

  private drawSkillText(c: Ctx): void {
    const b = this.box(), side = this.side(), mid = side.x + side.w / 2;
    BRANCHES.forEach((br, i) => label(c, br.name, b.x + ROOT.x + (i - 1) * BRANCH_W, b.y + b.h - 18, { align: 'center', color: 'text_muted' }));
    const row = must(skillRow(this.chosen), 'the chosen skill');
    label(c, row.name, mid, side.y + 98, { align: 'center', size: fitSize(c, row.name, side.w - 24, 20) });
    const about = fitWrap(c, row.about, side.w - 20, 16, 5);
    about.lines.forEach((l, i) => label(c, l, mid, side.y + 122 + i * lineH(15), { align: 'center', size: about.size }));
    const block = learnBlock(this.world, row.id), button = this.learnButton();
    if (block === 'done') return;
    label(c, 'Learn', button.x + button.w / 2 + 12 - row.cost * 6, button.y + 21, { align: 'right', color: block ? 'text_muted' : 'cream' });
    if (!block) keycapText(c, button, hintFor('interact'));
  }
}
