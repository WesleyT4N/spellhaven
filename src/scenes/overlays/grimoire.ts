// The grimoire, a book with two pages. Spells: a row for each combination of runes and a column for each shape, with
// what each spell he has cast costs, and the hints he has been given for the ones he has not. Skills: the skill tree (data/skills.ts), his level and the points he has to spend, where a point
// buys a skill. It only asks: learning is a `learn` act handed to the play scene, and skills.ts decides.
// Opened with G; Esc, G again or a tap outside shuts it. The craft key, or left from the tree's left edge, turns the page.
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
import { iconCentred, icon, inRect, kitColor, label, panel, type Rect, uiFont } from '../ui';
import type { Overlay } from './overlay';
import { closeHint, dim, tappedOutside } from '../menu';
import { wrap } from './wrap';
import { must } from '../../must';

const ROW_H = 20, TOP = 36, PAD = 10, SIDE_W = 150, NODE = 34;
/** The shapes' heading over the spell table, and where each shape's column starts. */
const HEAD = 14, SHAPE_X = 150, SHAPE_W = 46;
/** How tall the panel is, in game pixels. tests/runes.ts holds it inside the screen. */
export const grimoireHeight = (): number => TOP + HEAD + SPELLS.length * ROW_H + 34;
const iconOf = (rune: string): string => `${RUNES.find(r => r.id === rune)?.icon ?? 'rune_empty'}_20`;

export type GrimoirePage = 'spells' | 'skills';
const PAGES: ReadonlyArray<{ id: GrimoirePage; name: string }> = [{ id: 'spells', name: 'Spells' }, { id: 'skills', name: 'Skills' }];

/** Why a skill cannot be learned, in a few words for the side panel. */
const BLOCKED = { done: 'Learned', locked: 'Learn the one above first', points: 'No skill points', unknown: '' } as const;

export class GrimoireOverlay implements Overlay {
  page: GrimoirePage;
  /** The skill chosen on the skills page. */
  chosen = TWIN_RUNES;

  constructor(private world: World, private act: (a: Act) => void = () => {}, page: GrimoirePage = 'spells') {
    this.page = page;
  }

  private box(): Rect {
    const w = Math.min(480, view.w - 24), h = grimoireHeight();
    return { x: Math.round((view.w - w) / 2), y: Math.round((H - h) / 2), w, h };
  }
  private tabBox(i: number): Rect { const b = this.box(); return { x: b.x + 122 + i * 74, y: b.y + 9, w: 70, h: 22 }; }
  private button(): Rect { const b = this.box(); return { x: b.x + b.w - 84, y: b.y + b.h - 34, w: 68, h: 24 }; }
  private side(): Rect { const b = this.box(); return { x: b.x + b.w - PAD - SIDE_W, y: b.y + TOP + 4, w: SIDE_W, h: b.h - TOP - 46 }; }
  private learnButton(): Rect { const s = this.side(); return { x: s.x + 10, y: s.y + s.h - 32, w: s.w - 20, h: 24 }; }
  /** The tree's own width: the box less the side panel. */
  private treeBox(): Rect { const b = this.box(), s = this.side(); return { x: b.x + PAD, y: s.y, w: s.x - b.x - PAD * 2, h: s.h }; }
  /** Where a skill's node sits: the root over the middle, each branch a column under it. */
  node(row: SkillRow): Rect {
    const t = this.treeBox(), col = row.branch === null ? 1 : BRANCHES.findIndex(br => br.id === row.branch);
    const cx = t.x + Math.round(t.w * (col * 2 + 1) / 6), y = row.tier === 0 ? t.y + 6 : t.y + 72 + (row.tier - 1) * 62;
    return { x: cx - NODE / 2, y, w: NODE, h: NODE };
  }

  private turn(page: GrimoirePage): void { if (page !== this.page) { this.page = page; this.chosen = TWIN_RUNES; } }
  private learn(): void { if (!learnBlock(this.world, this.chosen)) this.act({ kind: 'learn', skill: this.chosen }); }

  /** Move round the tree: up and down a branch (the root is over every branch), left and right across them. */
  private move(ui: UiInput): void {
    const at = skillRow(this.chosen) ?? must(skillRow(TWIN_RUNES), 'the root skill');
    const col = at.branch === null ? 1 : BRANCHES.findIndex(br => br.id === at.branch);
    const find = (c: number, tier: number): string | undefined => SKILLS.find(s => s.tier === tier && (tier === 0 || s.branch === BRANCHES[c]?.id))?.id;
    let next: string | undefined;
    if (ui.up) next = at.tier <= 1 ? TWIN_RUNES : find(col, at.tier - 1);
    else if (ui.down) next = find(col, at.tier + 1);
    else if (ui.left && at.tier > 0) next = col > 0 ? find(col - 1, at.tier) : undefined;
    else if (ui.right && at.tier > 0) next = find(col + 1, at.tier);
    // left from the tree's left edge, or from the root, turns back to the spells
    if (ui.left && !next && (at.tier === 0 || col === 0)) { this.turn('spells'); return; }
    if (next) this.chosen = next;
  }

  update(ui: UiInput): 'close' | void {
    if (ui.cancel || (ui.tap && inRect(ui.tap, this.button())) || tappedOutside(ui, this.box())) return 'close';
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
      else for (const s of SKILLS) if (inRect(tap, this.node(s))) this.chosen = s.id;
    }
  }

  draw(c: Ctx): void {
    dim(c);
    const b = this.box();
    panel(c, 'panel_parchment', b);
    PAGES.forEach((p, i) => panel(c, p.id === this.page ? 'button_primary' : 'button_secondary', this.tabBox(i)));
    panel(c, 'button_secondary', this.button());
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

  private drawSkills(c: Ctx): void {
    const w = this.world, root = must(skillRow(TWIN_RUNES), 'the root skill');
    // the lines between skills: lit gold where the skill below is learned
    const line = (x: number, y: number, lw: number, lh: number, lit: boolean): void => {
      c.fillStyle = kitColor(lit ? 'highlight' : 'wood_shade');
      c.fillRect(x, y, lw, lh);
    };
    const r = this.node(root), midY = r.y + NODE + 13;
    const cols = BRANCHES.map(br => this.node(must(SKILLS.find(s => s.branch === br.id && s.tier === 1), `the first ${br.name} skill`)));
    const first = must(cols[0], 'the first branch'), last = must(cols[cols.length - 1], 'the last branch');
    line(r.x + NODE / 2 - 1, r.y + NODE, 2, midY - r.y - NODE, hasSkill(w, TWIN_RUNES));
    line(first.x + NODE / 2 - 1, midY, last.x - first.x + 2, 2, hasSkill(w, TWIN_RUNES));
    for (const s of SKILLS) {
      if (!s.needs) continue;
      const n = this.node(s), above = this.node(must(skillRow(s.needs), 'the skill above'));
      const top = s.tier === 1 ? midY : above.y + NODE;
      line(n.x + NODE / 2 - 1, top, 2, n.y - top, hasSkill(w, s.id));
    }
    for (const s of SKILLS) {
      const n = this.node(s), open = hasSkill(w, s.id) || !learnBlock(w, s.id);
      if (s.id === this.chosen) panel(c, 'select_ring_30', { x: n.x - 2, y: n.y - 2, w: NODE + 4, h: NODE + 4 });
      panel(c, 'slot_34', n);
      // a skill not learned yet is faded; one that can be learned now is less so
      c.globalAlpha = hasSkill(w, s.id) ? 1 : open ? 0.7 : 0.3;
      iconCentred(c, s.icon, n.x + NODE / 2, n.y + NODE / 2, 1);
      c.globalAlpha = 1;
    }
    panel(c, 'panel_parchment_flat', this.side());
    if (!learnBlock(w, this.chosen)) panel(c, 'button_primary', this.learnButton());
  }

  drawText(c: Ctx): void {
    const b = this.box(), btn = this.button(), w = this.world;
    label(c, 'Grimoire', b.x + 18, b.y + 27, { size: 24 });
    const points = skillPoints(w.progress);
    PAGES.forEach((p, i) => {
      const t = this.tabBox(i), name = p.id === 'skills' && points > 0 ? `${p.name} (${points})` : p.name;
      label(c, name, t.x + t.w / 2, t.y + 15, { align: 'center', color: p.id === this.page ? 'cream' : 'text' });
    });
    label(c, closeHint('grimoire'), b.x + b.w - 18, b.y + 25, { align: 'right', color: 'text_muted' });
    label(c, 'Close', btn.x + btn.w / 2, btn.y + 16, { align: 'center' });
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
      label(c, name, b.x + 68, y, { color: found.length ? 'text' : 'text_muted' });
      // each shape: its mana once cast, a dash until then
      SHAPES.forEach((shape, k) => {
        const row = spellFor(spell.runes, shape.id), known = !!row && s.known.includes(row.id);
        if (!learned(shape.id)) return;
        label(c, known && row ? String(manaCost(this.world, row.mana)) : '-', b.x + SHAPE_X + k * SHAPE_W, y, { size: 12, color: known ? 'text' : 'text_muted' });
      });
      // a hint he has been given, after the shapes, on two lines when it is long
      if (s.hinted.includes(spell.id) && !s.known.includes(spell.id)) {
        const x = b.x + SHAPE_X + SHAPES.length * SHAPE_W;
        c.font = uiFont(12);
        const lines = wrap(`"${spell.hint}"`, b.x + b.w - 18 - x, t => c.measureText(t).width).slice(0, 2);
        lines.forEach((l, j) => label(c, l, x, y + (lines.length > 1 ? j * 9 - 5 : 0), { size: 12, color: 'text_muted' }));
      }
    });
    label(c, `${s.known.length} of ${everySpell().length} spells found.`, b.x + 18, b.y + b.h - 17, { size: 12, color: 'text_muted' });
  }

  private drawSkillText(c: Ctx): void {
    const b = this.box(), w = this.world, side = this.side(), t = this.treeBox();
    BRANCHES.forEach((br, i) => {
      const n = this.node(must(SKILLS.find(s => s.branch === br.id && s.tier === 3), `the last ${br.name} skill`));
      label(c, br.name, t.x + Math.round(t.w * (i * 2 + 1) / 6), n.y + NODE + 15, { align: 'center', color: 'text_muted' });
    });
    const points = skillPoints(w.progress);
    label(c, `Level ${levelOf(w.progress.xp)}    ${points} skill point${points === 1 ? '' : 's'}`, b.x + 18, b.y + b.h - 17, { color: points ? 'good' : 'text_muted' });
    const row = skillRow(this.chosen);
    if (!row) return;
    label(c, row.name, side.x + 10, side.y + 22, { size: 20 });
    c.font = uiFont(16);
    wrap(row.about, side.w - 20, s => c.measureText(s).width).slice(0, 5).forEach((l, i) => label(c, l, side.x + 10, side.y + 44 + i * 14));
    const block = learnBlock(w, row.id), lb = this.learnButton();
    if (block) label(c, BLOCKED[block], lb.x + lb.w / 2, lb.y + 16, { align: 'center', color: block === 'done' ? 'good' : 'text_muted' });
    else label(c, 'Learn', lb.x + lb.w / 2, lb.y + 16, { align: 'center', color: 'cream' });
  }
}
