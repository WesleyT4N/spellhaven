// The asset lab: one place to look at every sprite, character animation, spell effect and sound the game
// ships, played on the game's own canvas, and to tweak the numbers beside them (timing, anchor points, layers,
// volumes) and write them back to the JSON files under assets/. Dev build only: F2, or open the page at #lab.
//
// Nothing here names an asset. The four lists come from the asset registry (see catalogue.ts), and the editor
// shows whatever fields an entry has, so new art, new effects and new fields appear without touching this file.
// Tweaks change the very objects the game reads, so they also show in play until the page reloads.
// This file is the lab's settings and its two panels. What it draws between them is stage.ts, the game played on the
// Test ground tab testGround.ts, the JSON files being edited tweaks.ts, and the form that edits them settingsForm.ts.
import { assetData, assetDataPaths, assetImage, assetModel, assetPaths, inkIsOn, setInk } from '../../engine/assets';
import { audition } from '../../engine/audio';
import type { InkRule } from '../../engine/ink';
import { H, TILE, within, type Ctx } from '../../engine/gfx';
import { tapped } from '../../engine/input';
import { STEP_HZ } from '../../game/clock';
import { SHAPES, everySpell, findSpell } from '../../game/data/spells';
import { EFFECTS, isEffectName } from '../../game/fx';
import { isRecord } from '../../guards';
import { DEV_BOX_LEGEND } from '../../scenes/devBoxes';
import type { Scene } from '../../scenes/scene';
import { spellSounds } from '../../scenes/sound';
import { label } from '../../scenes/ui';
import { BURSTS, STEADY } from '../../scenes/worldRecipes';
import { buildCatalogue, effectProblems, getAt, type Catalogue } from './catalogue';
import { button, check, choice, h, row, targetOf } from './dom';
import { saveButton, settingsForm, type Entry, type FormHost } from './settingsForm';
import { SpellReach } from './reach';
import { reachForm, spellPicker, type ReachHost } from './reachForm';
import { drawTab, fpsOf, LEFT_W, onStage, panels, RIGHT_W, SMALL_W, stageRect, type Background, type Shown } from './stage';
import { FX, SHAPE, TestGround } from './testGround';
import { INK_JSON, Tweaks } from './tweaks';

export const TABS = ['sprites', 'anims', 'fx', 'models', 'sounds', 'play'] as const;
export type Tab = typeof TABS[number];
const TAB_NAMES: Record<Tab, string> = { sprites: 'Sprites', anims: 'Animations', fx: 'Effects', models: 'Models', sounds: 'Sounds', play: 'Test ground' };
/** One thing in a tab's list. */
interface Item { key: string; text: string; group?: boolean }

/** The spell the test ground starts on, where there is no list to pick one from. */
const FIRST_SPELL = 'sprinkle';
/** A screen with no room for both panels beside the game: a phone, or a small window. */
const smallScreen = (): boolean => window.innerWidth < 1000;

export class LabScene implements Scene, FormHost, ReachHost {
  catalogue: Catalogue = buildCatalogue(assetPaths(''), Object.fromEntries(assetDataPaths('').map(p => [p, assetData(p)])));
  tab: Tab = 'fx';
  /** The picked entry of each tab. */
  pick: Record<Tab, string> = { sprites: '', anims: '', fx: '', models: '', sounds: '', play: '' };
  /** Steps played, at the chosen speed. */
  t = 0;
  speed = 1;
  paused = false;
  /** The Models tab shows the model over its sprite, not turning. */
  fitted = false;
  /** Whole-pixel zoom, or 0 to fit the window. */
  zoom = 0;
  bg: Background = 'grass';
  /** Sprites: grid cell size in pixels, 0 for none. */
  grid = 0;
  /** Animations: one direction, or 'all'. */
  dir = 'all';
  /** Draw anchor and foot points and frame boxes. */
  marks = true;
  /** Show sprites with their ink outline (assets/ink.json), as the game draws them, or as the plain files. */
  get ink(): boolean { return inkIsOn(); }
  set ink(on: boolean) { setInk(on); }
  /** Effects: where the mage stands in. */
  stand: 'none' | 'feet' | 'staff' = 'feet';
  flip = false;
  /** Effects: turn about the anchor, in degrees. */
  angle = 0;
  /** Effects played along with the picked one. */
  along = new Set<string>();
  volume = 1;
  rate = 1;
  filter = '';
  status = '';
  /** Whether the dev server is there to write files (null until it has answered). */
  canSave: boolean | null = null;

  /** The files being edited. */
  readonly tweaks = new Tweaks(this.catalogue);
  /** The Test ground tab's game. */
  readonly ground = new TestGround();
  /** How far the spells reach, being changed on the Test ground tab. */
  readonly reach = new SpellReach();
  /** On a small screen the test ground has one panel, and it folds away to leave the game the whole screen. */
  folded = false;
  private opener = h('button', { class: 'lab-open', onclick: () => this.fold(false) }, 'Spells');
  private left = h('div', { class: 'lab left' });
  private right = h('div', { class: 'lab right' });
  /** Stops the sound being played from the list. */
  private hush: () => void = () => undefined;

  constructor(private onClose: () => void, private onPick: () => void = () => {}) {
    // typing in a panel must not reach the game's keys (which also swallow Space and the arrows); F2 still closes
    for (const el of [this.left, this.right]) el.addEventListener('keydown', e => { if (e.code !== 'F2') e.stopPropagation(); });
    for (const tab of TABS) this.pick[tab] = tab === 'play' ? '' : this.items(tab).find(i => !i.group)?.key ?? '';
    this.ground.onCast = spell => { if (this.tab === 'play' && this.pick.play !== spell && !this.pick.play.startsWith(FX)) this.choose(spell, false); };
    window.addEventListener('resize', () => { if (this.right.isConnected) this.layOut(); });
    // only the dev server (`npm run dev`) can save; a built page, served or opened from disk, has nothing to ask
    if (import.meta.env.DEV) {
      fetch('/__lab/ping').then(r => r.json()).then((j: unknown) => { this.canSave = isRecord(j) && !!j.ok; }, () => { this.canSave = false; }).then(() => this.buildRight());
    } else this.canSave = false;
  }

  // ---- opening, closing, picking ----

  show(): void { document.body.append(this.left, this.right, this.opener); this.refresh(); }
  /** Rebuild both panels from the lab's state. */
  refresh(): void { this.layOut(); this.buildLeft(); this.buildRight(); }
  hide(): void { this.left.remove(); this.right.remove(); this.opener.remove(); this.hush(); }

  /** The test ground on a small screen: one panel, for a thumb, and no list. It is on the right, or under the game on a phone held upright. */
  private get small(): boolean { return this.tab === 'play' && smallScreen(); }
  /** Give the panels their places for this tab and screen, and the picture what is left. */
  private layOut(): void {
    const small = this.small, away = small && this.folded, under = small && window.innerWidth < window.innerHeight;
    panels.left = small ? 0 : LEFT_W;
    panels.right = away || under ? 0 : small ? SMALL_W : RIGHT_W;
    this.left.hidden = small;
    this.right.hidden = away;
    this.right.classList.toggle('small', small);
    this.right.style.width = under ? '100%' : `${panels.right}px`;
    this.right.style.top = under ? `${Math.round(document.getElementById('game')?.getBoundingClientRect().bottom ?? window.innerHeight / 2)}px` : '0';
    this.opener.hidden = !away;
  }
  /** Fold a small screen's panel away, or bring it back. */
  fold(away: boolean): void { this.folded = away; this.refresh(); }

  // ---- the picked spell (reachForm.ts) ----

  get spell(): string { return this.pick.play; }
  /** Pick a spell on the test ground, and cast it if asked. The list keeps its place. */
  choose(spell: string, cast: boolean): void {
    this.pick.play = spell;
    this.ground.open(spell, cast);
    for (const el of this.left.querySelectorAll('.list button')) el.classList.toggle('on', el.getAttribute('title') === spell);
    this.buildRight();
    this.onPick();
  }

  /** Everything a tab lists, in order. Group rows open a view of the whole folder. */
  items(tab: Tab): Item[] {
    const c = this.catalogue;
    if (tab === 'anims') return c.clips.map(e => ({ key: `${e.json}#${e.clip}`, text: e.name }));
    if (tab === 'fx') return c.effects.filter(e => e.name in EFFECTS).map(e => ({ key: e.name, text: e.name }));
    if (tab === 'sounds') return c.sounds.map(e => ({ key: e.name, text: e.name }));
    // a model with several shapes (the trees) lists each
    if (tab === 'models') return c.models.flatMap(e => {
      const n = assetModel(e.sprite)?.shapes.length ?? 1;
      return Array.from({ length: n }, (_, i) => ({ key: `${e.path}#${i}`, text: n > 1 ? `${e.name} ${i}` : e.name }));
    });
    // the spells, cast by the mage, each combination of runes under each shape; then the world's toon effects, played beside
    // him (a burst over and over, a steady one held)
    if (tab === 'play') return [
      ...SHAPES.flatMap(shape => [
        { key: `${SHAPE}${shape.id}`, text: shape.name, group: true },
        ...everySpell().filter(s => s.shape.kind === shape.id).map(s => ({ key: s.id, text: `${s.name}  (${s.runes.join(' + ')})` })),
      ]),
      { key: `${FX}*`, text: 'Effects', group: true },
      ...Object.keys(BURSTS).map(n => ({ key: `${FX}${n}`, text: n })),
      ...Object.keys(STEADY).map(n => ({ key: `${FX}${n}`, text: `${n}  (steady)` })),
    ];
    const out: Item[] = [];
    let group: string | null = null;
    for (const s of c.sprites) {
      if (s.group !== group) { group = s.group; out.push({ key: `${s.group}/*`, text: s.group || 'assets', group: true }); }
      out.push({ key: s.path, text: s.name });
    }
    return out;
  }

  select(tab: Tab, key?: string): void {
    this.tab = tab;
    if (key !== undefined && this.items(tab).some(i => i.key === key)) this.pick[tab] = key;
    // picking a spell from the list casts it; picking an effect plays it beside the mage
    if (tab === 'play' && !this.pick.play && smallScreen()) this.pick.play = FIRST_SPELL;
    if (tab === 'play') this.ground.open(this.pick.play, key !== undefined && this.pick.play === key);
    this.t = 0;
    this.along.clear();
    this.status = '';
    if (tab === 'sprites') this.grid = this.pick.sprites.startsWith('tiles/') && !this.pick.sprites.endsWith('*') ? TILE : 0;
    this.refresh();
    this.onPick();
  }

  /** The parts of the picked spell, and the sounds its cast is heard as: one for each element, then its shape's. */
  private spellParts(): Node[] {
    const spell = findSpell(this.pick.play);
    if (!spell) return [];
    const shape = SHAPES.find(s => s.id === spell.shape.kind);
    return [
      h('h2', {}, spell.name),
      row('Runes', h('span', {}, spell.runes.join(' + '))),
      row('Shape', h('span', {}, shape?.name ?? spell.shape.kind)),
      row('Effects', h('span', {}, spell.effects.map(e => e.tag).join(', '))),
      row('Sounds', h('span', {}, spellSounds(spell.id).join(' + '))),
    ];
  }

  // ---- the files being edited (tweaks.ts) ----

  /** The JSON file behind the picked entry and the parts of it the editor shows. */
  private editing(): Entry | null {
    const c = this.catalogue, key = this.pick[this.tab];
    if (this.tab === 'anims') {
      const e = c.clips.find(x => `${x.json}#${x.clip}` === key);
      return e ? { json: e.json, roots: [['cell'], ['foot'], [e.clip]] } : null;
    }
    if (this.tab === 'fx') {
      const e = c.effects.find(x => x.name === key);
      return e ? { json: e.json, roots: [e.table ? [e.table, e.name] : [e.name]] } : null;
    }
    if (this.tab === 'sounds') {
      const e = c.sounds.find(x => x.name === key);
      return e?.json && e.key ? { json: e.json, roots: [e.table ? [e.table, e.key] : [e.key]] } : null;
    }
    return null;
  }

  /** Write a file back through the dev server, and say how it went. */
  async save(json: string): Promise<boolean> {
    const { saved, status } = await this.tweaks.save(json);
    if (status) { this.status = status; this.buildRight(); }
    return saved;
  }

  // ---- panels ----

  redraw(): void { this.buildRight(); }

  private buildLeft(): void {
    const items = this.items(this.tab), f = this.filter.toLowerCase();
    const list = h('div', { class: 'list' }, ...items.filter(i => !f || i.key.toLowerCase().includes(f)).map(i =>
      h('button', { class: `${i.group ? 'group' : ''} ${i.key === this.pick[this.tab] ? 'on' : ''}`, title: i.key, onclick: () => this.select(this.tab, i.key) }, i.text)));
    const filter = h('input', { type: 'text', placeholder: 'filter', value: this.filter, oninput: e => { this.filter = targetOf(e, HTMLInputElement).value; this.buildLeft(); filterFocus(); } });
    const filterFocus = (): void => { const el = this.left.querySelector('input'); el?.focus(); el?.setSelectionRange(this.filter.length, this.filter.length); };
    this.left.replaceChildren(
      h('h2', {}, 'Asset lab'),
      h('div', { class: 'row' }, ...TABS.map(t => button(`${TAB_NAMES[t]} ${this.items(t).filter(i => !i.group).length}`, () => this.select(t), { on: t === this.tab }))),
      h('div', { class: 'row' }, filter),
      items.length ? list : h('div', { class: 'muted' }, this.tab === 'sounds' ? 'No sound files under assets/ yet.' : 'Nothing here yet.'),
    );
  }

  private buildRight(): void {
    const redo = <T>(set: (v: T) => void) => (v: T): void => { set(v); this.buildRight(); };
    const kids: Array<Node | false> = [
      h('div', { class: 'row' }, button(this.small ? 'Back to the game' : 'Back to the game (F2)', this.onClose), this.small && button('Hide', () => this.fold(true))),
    ];
    if (this.tab === 'play') {
      const ground = this.ground, picked = findSpell(this.pick.play), form = reachForm(this.reach, this);
      ground.spell = picked ? picked.id : '';
      if (form.length) kids.push(
        h('h2', {}, `Spell reach: ${picked?.name ?? ''}`), ...(this.small ? spellPicker(this) : []), ...form,
        row('Outline', check('show where it lands', ground.area, redo(v => { ground.area = v; }))),
      );
      kids.push(
        h('h2', {}, 'Test ground'),
        row('Speed', ...choice<number>([[0.1, '0.1x'], [0.25, '1/4'], [0.5, '1/2'], [1, '1x']], this.speed > 1 ? 1 : this.speed, redo(v => { this.speed = v; }))),
        row('Play', button(this.paused ? 'Play' : 'Pause', () => { this.paused = !this.paused; this.buildRight(); }),
          button('step >', () => { this.paused = true; this.inGap(() => ground.step()); this.buildRight(); })),
        row('Mana', check('never runs out', ground.mana, redo(v => { ground.mana = v; }))),
        row('Targets', check('come back after a moment', ground.respawn, redo(v => { ground.respawn = v; }))),
        row('Hitboxes', check('show boxes and reaches', ground.boxes, redo(v => { ground.boxes = v; }))),
        ground.boxes && h('div', { class: 'muted' }, ...DEV_BOX_LEGEND.map(l => h('div', { style: `color: ${l.color}` }, l.text))),
        h('div', { class: 'row' },
          button('Start again', () => { ground.reset(); this.buildRight(); }),
          button('State and events', () => { this.inGap(() => { ground.pressDebug(); if (this.paused) ground.step(); }); })),
        ...this.spellParts(),
        h('h2', {}, 'What happened'),
        ground.logEl,
      );
      this.right.replaceChildren(...kids.filter((k): k is Node => k !== false));
      return;
    }
    kids.push(
      h('h2', {}, 'View'),
      row('Zoom', ...choice<number>([[0, 'fit'], [1, '1x'], [2, '2x'], [3, '3x'], [4, '4x'], [6, '6x']], this.zoom, redo(v => { this.zoom = v; }))),
      row('Behind', ...choice<Background>([['grass', 'grass'], ['dark', 'dark'], ['light', 'light'], ['checker', 'checker']], this.bg, redo(v => { this.bg = v; }))),
    );
    const inkRule = assetData<InkRule>(INK_JSON);
    if (inkRule && this.tab !== 'sounds') kids.push(
      row('Ink', check('outline', this.ink, redo(v => { this.ink = v; })),
        check('heavy', inkRule.corners, redo(v => this.tweaks.set(INK_JSON, 'corners', v))),
        h('input', { type: 'color', value: inkRule.color, title: 'Outline colour', onchange: e => { this.tweaks.set(INK_JSON, 'color', targetOf(e, HTMLInputElement).value); this.buildRight(); } }),
        this.tweaks.changed(INK_JSON).length > 0 && saveButton(this, 'Save', INK_JSON)),
    );
    if (this.tab === 'models') kids.push(
      row('Turn', button(this.paused ? 'Turn' : 'Stop', () => { this.paused = !this.paused; this.buildRight(); }), button('Front', () => { this.t = 0; })),
      row('Show', ...choice<boolean>([[false, 'turning'], [true, 'on its sprite']], this.fitted, redo(v => { this.fitted = v; }))),
    );
    if (this.tab === 'anims' || this.tab === 'fx') kids.push(
      row('Speed', ...choice<number>([[0.1, '0.1x'], [0.25, '1/4'], [0.5, '1/2'], [1, '1x'], [2, '2x']], this.speed, redo(v => { this.speed = v; }))),
      row('Play', button(this.paused ? 'Play' : 'Pause', () => { this.paused = !this.paused; this.buildRight(); }),
        button('< frame', () => this.nudge(-1)), button('frame >', () => this.nudge(1)), button('Restart', () => { this.t = 0; })),
      row('Marks', check('anchor, feet, frame box and a monster\'s hitboxes', this.marks, redo(v => { this.marks = v; }))),
    );
    if (this.tab === 'sprites') kids.push(
      row('Grid', ...choice<number>([[0, 'off'], [8, '8'], [16, '16'], [32, '32'], [48, '48'], [64, '64']], this.grid, redo(v => { this.grid = v; }))),
    );
    if (this.tab === 'anims') {
      const e = this.catalogue.clips.find(x => `${x.json}#${x.clip}` === this.pick.anims);
      if (e) kids.push(row('Facing', h('select', { onchange: ev => { this.dir = targetOf(ev, HTMLSelectElement).value; } },
        ...['all', ...e.dirs].map(d => h('option', { value: d, selected: d === this.dir }, d)))));
    }
    if (this.tab === 'fx') {
      kids.push(
        row('Mage', ...choice<LabScene['stand']>([['none', 'none'], ['feet', 'feet on anchor'], ['staff', 'staff on anchor']], this.stand, redo(v => { this.stand = v; }))),
        row('Turn', check('flip', this.flip, redo(v => { this.flip = v; })),
          h('select', { onchange: ev => { this.angle = Number(targetOf(ev, HTMLSelectElement).value); } },
            ...[0, 45, 90, 135, 180, 225, 270, 315].map(a => h('option', { value: a, selected: a === this.angle }, `${a} deg`)))),
        h('h2', {}, 'Play along with'),
        h('div', { class: 'row' }, ...this.items('fx').filter(i => i.key !== this.pick.fx).map(i =>
          check(i.text, this.along.has(i.key), on => { if (on) this.along.add(i.key); else this.along.delete(i.key); }))),
      );
      const fx = this.pick.fx, def = isEffectName(fx) ? EFFECTS[fx] : undefined;
      const bad = def ? effectProblems(def, assetImage(def.file)) : [];
      kids.push(...bad.map(b => h('div', { class: 'bad' }, b)));
    }
    if (this.tab === 'sounds') {
      const e = this.catalogue.sounds.find(x => x.name === this.pick.sounds);
      const slider = (value: number, max: number, set: (v: number) => void): HTMLInputElement =>
        h('input', { type: 'range', min: 0, max, step: 0.05, value, oninput: ev => set(Number(targetOf(ev, HTMLInputElement).value)) });
      if (e) kids.push(
        h('h2', {}, 'Listen'),
        ...e.files.map(f => h('div', { class: 'row' }, button('Play', () => this.play(f, e)), h('span', { class: 'muted' }, f))),
        row('Volume', slider(this.volume, 1, v => { this.volume = v; })),
        row('Speed', slider(this.rate, 2, v => { this.rate = v; })),
      );
    }
    const entry = this.editing();
    if (entry) kids.push(...settingsForm(this.tweaks, entry, this));
    this.right.replaceChildren(...kids.filter((k): k is Node => k !== false));
  }

  /** Play a file by itself (engine/audio.ts), at the volume and rate its table entry gives it (times the sliders). */
  private play(file: string, e: { json?: string; table?: string; key?: string }): void {
    const got = e.json && e.key ? getAt(this.tweaks.doc(e.json)?.data ?? null, e.table ? [e.table, e.key] : [e.key]) : undefined;
    const def = isRecord(got) ? got : undefined;
    const num = (v: unknown): number => (typeof v === 'number' ? v : 1);
    this.hush();
    this.hush = audition(file, { volume: Math.max(0, Math.min(1, this.volume * num(def?.volume))), rate: Math.max(0.1, this.rate * num(def?.rate)) });
  }

  // ---- time ----

  /** Pause and move one frame forward or back. */
  private nudge(by: number): void {
    const per = STEP_HZ / fpsOf(this);
    this.paused = true;
    this.t = Math.max(0, (Math.floor(this.t / per + 1e-6) + by) * per);
    this.buildRight();
  }

  /** Run the test ground on the screen it is drawn on, the space between the panels, so a click presses what is drawn under it. */
  private inGap(run: () => void): void { within(stageRect(), run); }

  update(): void {
    if (this.tab === 'play') {
      this.inGap(() => this.ground.update(this.speed, this.paused));
      return;
    }
    if (!this.paused) this.t += this.speed;
    const tap = tapped();
    if (tap && this.tab === 'sprites') {
      const hit = this.shown.tiles.find(r => tap.x >= r.x && tap.y >= r.y && tap.x < r.x + r.w && tap.y < r.y + r.h);
      if (hit) this.select('sprites', hit.key);
    }
  }

  // ---- drawing (stage.ts) ----

  /** What the last drawing showed: its lines of text, and where each sprite of a folder landed, for a click. */
  private shown: Shown = { info: [], notes: [], tiles: [] };

  /** The test ground's world is shown between the panels, and the HD stage's canvas with it. */
  worldPart(): { x: number; w: number } | null { return this.tab === 'play' ? stageRect() : null; }

  draw(c: Ctx): void {
    this.shown = { info: [], notes: [], tiles: [] };
    if (this.tab === 'play') onStage(c, stageRect(), () => this.ground.draw(c));
    else this.shown = drawTab(c, this);
  }

  drawText(c: Ctx): void {
    const s = stageRect();
    if (this.tab === 'play') {
      onStage(c, s, () => this.ground.drawText(c));
      if (this.paused || this.speed < 1) label(c, this.paused ? 'paused' : `${this.speed}x speed`, s.x + s.w - 8, 16, { align: 'right', outline: true, size: 16, color: 'highlight' });
      return;
    }
    this.shown.info.forEach((line, i) => label(c, line, s.x + s.w / 2, 18 + i * 14, { align: 'center', outline: true, size: i ? 12 : 16 }));
    for (const n of this.shown.notes) label(c, n.text, n.x, n.y, { align: 'center', outline: true, size: 12 });
    const dirty = Object.keys(this.tweaks.dirty());
    if (dirty.length) label(c, `unsaved tweaks: ${dirty.join(', ')}`, s.x + s.w / 2, H - 8, { align: 'center', outline: true, size: 12, color: 'highlight' });
  }
}
