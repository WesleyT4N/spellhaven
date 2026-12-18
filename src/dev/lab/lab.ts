// The asset lab: one place to look at every sprite, character animation, spell effect and sound the game
// ships, played on the game's own canvas, and to tweak the numbers beside them (timing, anchor points, layers,
// volumes) and write them back to the JSON files under assets/. Dev build only: F2, or open the page at #lab.
//
// Nothing here names an asset. The four lists come from the asset registry (see catalogue.ts), and the editor
// shows whatever fields an entry has, so new art, new effects and new fields appear without touching this file.
// Tweaks change the very objects the game reads, so they also show in play until the page reloads.
import { assetData, assetDataPaths, assetImage, assetModel, assetPaths, assetUrl, drawable, inkImages, inkIsOn, setInk } from '../../engine/assets';
import { PITCH, eachCorner, type Four } from '../../engine/diorama';
import type { Face, V } from '../../engine/modelFile';
import type { InkRule } from '../../engine/ink';
import { cell, view, H, TILE, type Ctx } from '../../engine/gfx';
import { tapped } from '../../engine/input';
import { SHAPES, everySpell, findSpell, spellRow } from '../../game/data/spells';
import type { Intent } from '../../game/intent';
import { readControls, type Controls } from '../../scenes/controls';
import { MONSTER_BODY } from '../../game/actors';
import { MONSTER_FEET } from '../../game/monsters';
import { DEV_BOX_LEGEND } from '../../scenes/devBoxes';
import { PlayScene } from '../../scenes/play';
import { formatEvent } from '../ascii';
import { mergeControls, newRange, spellPresses, tendRange, type Range } from './playground';
import { STEP_HZ } from '../../game/clock';
import { EFFECTS, anchorOf, fxFrame, fxSteps, isEffectName } from '../../game/fx';
import { STAFF_H } from '../../game/spells';
import type { Scene } from '../../scenes/scene';
import { label } from '../../scenes/ui';
import { drawFrame } from '../../scenes/worldFx';
import { BURSTS, STEADY, isBurstName, isSteadyName } from '../../scenes/worldRecipes';
import { spellSounds } from '../../scenes/sound';
import {
  buildCatalogue, changes, clipFrame, effectProblems, fields, getAt, restore, setAt,
  type Catalogue, type Json, type JsonObject, type Path,
} from './catalogue';
import { button, check, choice, h, row, targetOf } from './dom';
import { isRecord } from '../../guards';

export const TABS = ['sprites', 'anims', 'fx', 'models', 'sounds', 'play'] as const;
export type Tab = typeof TABS[number];
const TAB_NAMES: Record<Tab, string> = { sprites: 'Sprites', anims: 'Animations', fx: 'Effects', models: 'Models', sounds: 'Sounds', play: 'Test ground' };
type Background = 'grass' | 'dark' | 'light' | 'checker';
const LEFT_W = 220, RIGHT_W = 320;
const INK_JSON = 'ink.json';
/** How far to the side of the caster the staff tip is (worldFx.ts uses the same number). */
const STAFF_X = 13;
/** Steps of nothing between two plays of an effect that plays once. */
const GAP = 30;
/** A corner of a quad: 0 top left, 1 top right, 2 bottom left, 3 bottom right. */
type Corner = 0 | 1 | 2 | 3;

/** A character sheet's foot point, where it gives one. */
function footOf(sheet: JsonObject): { x: number; y: number } | null {
  const f = sheet.foot;
  return isRecord(f) && typeof f.x === 'number' && typeof f.y === 'number' ? { x: f.x, y: f.y } : null;
}

/** One thing in a tab's list. */
interface Item { key: string; text: string; group?: boolean }
/** A JSON file being edited: the object the game reads, and a copy of it as it was when the lab first opened. */
interface Doc { data: Json; original: Json }

export class LabScene implements Scene {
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

  private docs = new Map<string, Doc>();
  private left = h('div', { class: 'lab left' });
  private right = h('div', { class: 'lab right' });
  private tiles: Array<{ key: string; x: number; y: number; w: number; h: number }> = [];
  private audio: HTMLAudioElement | null = null;

  // ---- the test ground: the real game, set up for trying spells ----
  /** Its own play scene and World, apart from the game the lab was opened over. Made when the tab first opens. */
  ground: { scene: PlayScene; range: Range } | null = null;
  /** Test ground: steps since the picked world effect started, to replay a burst. */
  private fxT = 0;
  /** Mana never runs out. */
  mana = true;
  /** Targets that die, and a villager that is healed, come back after a moment. */
  respawn = true;
  /** Test ground: draw the hitboxes and reaches (scenes/devBoxes.ts) over the world. */
  boxes = false;
  /** The last few events of the test ground, newest last. */
  log: string[] = [];
  /** Presses waiting to be played, one a step (a spell button's runes and cast). */
  private queue: Intent[] = [];
  /** Keys read since the game last took a step (in slow motion it takes fewer steps than the keys are read). */
  private pending: Controls | null = null;
  private owed = 0;
  private logEl = h('pre', { style: 'white-space: pre-wrap; margin: 4px 0; min-height: 11em' });

  constructor(private onClose: () => void, private onPick: () => void = () => {}) {
    // typing in a panel must not reach the game's keys (which also swallow Space and the arrows); F2 still closes
    for (const el of [this.left, this.right]) el.addEventListener('keydown', e => { if (e.code !== 'F2') e.stopPropagation(); });
    for (const tab of TABS) this.pick[tab] = tab === 'play' ? '' : this.items(tab).find(i => !i.group)?.key ?? '';
    // only the dev server (`npm run dev`) can save; a built page, served or opened from disk, has nothing to ask
    if (import.meta.env.DEV) {
      fetch('/__lab/ping').then(r => r.json()).then((j: unknown) => { this.canSave = isRecord(j) && !!j.ok; }, () => { this.canSave = false; }).then(() => this.buildRight());
    } else this.canSave = false;
  }

  // ---- opening, closing, picking ----

  show(): void { document.body.append(this.left, this.right); this.refresh(); }
  /** Rebuild both panels from the lab's state. */
  refresh(): void { this.buildLeft(); this.buildRight(); }
  hide(): void { this.left.remove(); this.right.remove(); this.audio?.pause(); }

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
        { key: `shape:${shape.id}`, text: shape.name, group: true },
        ...everySpell().filter(s => s.shape.kind === shape.id).map(s => ({ key: s.id, text: `${s.name}  (${s.runes.join(' + ')})` })),
      ]),
      { key: 'fx:*', text: 'Effects', group: true },
      ...Object.keys(BURSTS).map(n => ({ key: `fx:${n}`, text: n })),
      ...Object.keys(STEADY).map(n => ({ key: `fx:${n}`, text: `${n}  (steady)` })),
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
    if (tab === 'play') {
      if (!this.ground) this.resetGround();
      // picking a spell from the list casts it; picking an effect plays it beside the mage (stepGround)
      if (key !== undefined && this.pick.play === key && !key.startsWith('fx:') && !key.startsWith('shape:')) this.queue.push(...spellPresses(spellRow(key)));
      this.fxT = 0;
    }
    this.t = 0;
    this.along.clear();
    this.status = '';
    if (tab === 'sprites') this.grid = this.pick.sprites.startsWith('tiles/') && !this.pick.sprites.endsWith('*') ? TILE : 0;
    this.buildLeft();
    this.buildRight();
    this.onPick();
  }

  /** Start the test ground afresh. */
  resetGround(): void {
    const { world, range } = newRange();
    this.ground = { scene: new PlayScene(world, { keep: false }), range };
    this.ground.scene.showBoxes = this.boxes;
    this.queue = [];
    this.pending = null;
    this.log = [];
    this.logEl.textContent = '';
  }

  /** One step of the test ground, with the keys read since its last step and any queued spell presses. */
  stepGround(): void {
    const g = this.ground;
    if (!g) return;
    let controls = this.pending ?? readControls();
    this.pending = null;
    const queued = g.scene.overlays.open ? undefined : this.queue.shift();
    if (queued) controls = { ...controls, intent: { ...controls.intent, rune: queued.rune ?? controls.intent.rune, cast: queued.cast || controls.intent.cast, ...(queued.shape ? { shape: queued.shape } : {}) } };
    g.scene.showBoxes = this.boxes;
    const events = g.scene.step(controls);
    this.playFx(g.scene);
    tendRange(g.scene.world, g.range, { mana: this.mana, respawn: this.respawn });
    if (!events.length) return;
    this.log.push(...events.map(e => `${g.scene.world.step}: ${formatEvent(e)}`.slice(0, 110)));
    this.log.splice(0, Math.max(0, this.log.length - 12));
    this.logEl.textContent = this.log.join('\n');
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

  /** Test ground: the picked world effect, a little east of the mage and as high as a hit: a burst every 1.5 s, a steady one held. */
  private playFx(scene: PlayScene): void {
    const name = this.pick.play.startsWith('fx:') ? this.pick.play.slice(3) : '', m = scene.world.mage;
    if (isBurstName(name)) { if (this.fxT++ % Math.round(1.5 * STEP_HZ) === 0) scene.particles.burst(name, m.x + 36, m.y, 16); }
    else if (isSteadyName(name)) scene.particles.hold(`lab:${name}`, name, m.x + 36, m.y, 8);
  }

  // ---- the files being edited ----

  private doc(json: string): Doc | null {
    let d = this.docs.get(json);
    if (!d) {
      const data = assetData<Json>(json);
      if (data === undefined) return null;
      d = { data, original: structuredClone(data) };
      this.docs.set(json, d);
    }
    return d;
  }

  /** The JSON file behind the picked entry and the parts of it the editor shows. */
  private editing(): { json: string; roots: Path[] } | null {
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

  /** Change one value of a JSON asset in place. `path` is dotted, as in "effects.fireball-shot.fps". */
  set(json: string, path: string, value: number | boolean | string): void {
    const d = this.doc(json);
    if (!d) throw new Error(`no JSON asset ${json}`);
    const p = path.split('.').map(k => (/^\d+$/.test(k) ? Number(k) : k));
    if (typeof getAt(d.data, p) !== typeof value) throw new Error(`${json} has no ${typeof value} at ${path}`);
    setAt(d.data, p, value);
    if (json === INK_JSON) inkImages(assetData<InkRule>(INK_JSON)); // the same object as d.data; the outlines were made with the old rule: start them again
    this.edited(json);
  }

  /** After an edit: keep game/fx.ts's table in step, should it ever hold copies and not the same objects. */
  private edited(json: string): void {
    const d = this.docs.get(json);
    for (const e of this.catalogue.effects) {
      if (e.json !== json || !isEffectName(e.name) || !d) continue;
      const def = getAt(d.data, e.table ? [e.table, e.name] : [e.name]), live: unknown = EFFECTS[e.name];
      if (def && def !== live) Object.assign(EFFECTS[e.name], def);
    }
  }

  /** The files with unsaved tweaks, and what changed in each. */
  dirty(): Record<string, string[]> {
    const out: Record<string, string[]> = {};
    for (const [json, d] of this.docs) { const ch = changes(d.data, d.original); if (ch.length) out[json] = ch; }
    return out;
  }

  /** Write a file back through the dev server. */
  async save(json: string): Promise<boolean> {
    const d = this.doc(json);
    if (!d) return false;
    try {
      const r = await fetch('/__lab/save', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: json, data: d.data }) });
      const j: unknown = await r.json();
      if (!isRecord(j) || !j.ok) throw new Error(isRecord(j) && typeof j.error === 'string' ? j.error : undefined);
      d.original = structuredClone(d.data);
      this.status = `Saved ${typeof j.path === 'string' ? j.path : ''}`;
    } catch (e) {
      this.status = `Not saved: ${e instanceof Error ? e.message : String(e)}`;
    }
    this.buildRight();
    return this.status.startsWith('Saved');
  }

  // ---- panels ----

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
      h('div', { class: 'row' }, button('Back to the game (F2)', this.onClose)),
    ];
    if (this.tab === 'play') {
      kids.push(
        h('h2', {}, 'Test ground'),
        row('Speed', ...choice<number>([[0.1, '0.1x'], [0.25, '1/4'], [0.5, '1/2'], [1, '1x']], this.speed > 1 ? 1 : this.speed, redo(v => { this.speed = v; }))),
        row('Play', button(this.paused ? 'Play' : 'Pause', () => { this.paused = !this.paused; this.buildRight(); }),
          button('step >', () => { this.paused = true; this.stepGround(); this.buildRight(); })),
        row('Mana', check('never runs out', this.mana, redo(v => { this.mana = v; }))),
        row('Targets', check('come back after a moment', this.respawn, redo(v => { this.respawn = v; }))),
        row('Hitboxes', check('show boxes and reaches', this.boxes, redo(v => { this.boxes = v; if (this.ground) this.ground.scene.showBoxes = v; }))),
        this.boxes && h('div', { class: 'muted' }, ...DEV_BOX_LEGEND.map(l => h('div', { style: `color: ${l.color}` }, l.text))),
        h('div', { class: 'row' },
          button('Start again', () => { this.resetGround(); this.buildRight(); }),
          button('State and events', () => { this.pending = { ...(this.pending ?? readControls()), debug: true }; if (this.paused) this.stepGround(); })),
        ...this.spellParts(),
        h('h2', {}, 'What happened'),
        this.logEl,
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
        check('heavy', inkRule.corners, redo(v => this.set(INK_JSON, 'corners', v))),
        h('input', { type: 'color', value: inkRule.color, title: 'Outline colour', onchange: e => { this.set(INK_JSON, 'color', targetOf(e, HTMLInputElement).value); this.buildRight(); } }),
        INK_JSON in this.dirty() && button('Save', () => void this.save(INK_JSON), { disabled: !this.canSave, title: this.canSave ? `Rewrites assets/${INK_JSON}` : 'Needs the dev server (npm run dev)' })),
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
    kids.push(...this.editor());
    this.right.replaceChildren(...kids.filter((k): k is Node => k !== false));
  }

  /** Inputs for every number, switch and text of the picked entry, and the buttons that keep the tweaks. */
  private editor(): Node[] {
    const ed = this.editing(), d = ed && this.doc(ed.json);
    if (!ed || !d) return [];
    const state = h('div', { class: 'muted' });
    const refresh = (): void => {
      const n = changes(d.data, d.original).length;
      state.textContent = this.status || (n ? `${n} unsaved ${n === 1 ? 'change' : 'changes'} in ${ed.json}` : `${ed.json}: no changes`);
    };
    const rows: Node[] = [];
    for (const root of ed.roots) {
      const at = getAt(d.data, root);
      if (at === undefined) continue;
      for (const f of fields(at, root)) {
        const inList = typeof f.path[f.path.length - 1] === 'number';
        if (inList && typeof f.value === 'string') continue; // lists of names (the direction order) are not tweaks
        const was = getAt(d.original, f.path);
        const name = f.path.slice(root.length > 1 ? root.length : 0).join('.') || String(root[root.length - 1]);
        const apply = (el: HTMLInputElement, v: number | boolean | string): void => {
          setAt(d.data, f.path, v);
          this.edited(ed.json);
          el.classList.toggle('mod', v !== was);
          this.status = '';
          refresh();
        };
        let input: HTMLInputElement;
        if (typeof f.value === 'boolean') input = h('input', { type: 'checkbox', checked: f.value, onchange: e => { const el = targetOf(e, HTMLInputElement); apply(el, el.checked); } });
        else if (typeof f.value === 'number') input = h('input', {
          type: 'number', value: f.value, step: Number.isInteger(was) ? 1 : 0.05,
          oninput: e => { const el = targetOf(e, HTMLInputElement), v = Number(el.value); if (el.value !== '' && Number.isFinite(v)) apply(el, v); },
        });
        else input = h('input', { type: 'text', value: f.value, oninput: e => { const el = targetOf(e, HTMLInputElement); apply(el, el.value); } });
        input.title = `was ${JSON.stringify(was)}`;
        input.dataset.path = f.path.join('.');
        if (f.value !== was) input.classList.add('mod');
        rows.push(row(name, input));
      }
    }
    refresh();
    const text = h('textarea', { readonly: true, hidden: true });
    return [
      h('h2', {}, 'Settings'), ...rows,
      h('div', { class: 'row' },
        button('Save to file', () => void this.save(ed.json), { disabled: !this.canSave, title: this.canSave ? `Rewrites assets/${ed.json}` : 'Needs the dev server (npm run dev)' }),
        button('Copy JSON', () => {
          text.value = JSON.stringify(d.data, null, 2);
          text.hidden = false;
          void navigator.clipboard?.writeText(text.value).catch(() => {});
        }, { title: `The whole of assets/${ed.json} with the tweaks` }),
        button('Undo tweaks', () => { restore(d.data, d.original); this.edited(ed.json); this.status = ''; this.buildRight(); })),
      state,
      text,
    ];
  }

  /** Play a file with a plain Audio element, at the volume and rate its table entry gives it (times the sliders). */
  private play(file: string, e: { json?: string; table?: string; key?: string }): void {
    const url = assetUrl(file);
    if (!url) return;
    const got = e.json && e.key ? getAt(this.doc(e.json)?.data ?? null, e.table ? [e.table, e.key] : [e.key]) : undefined;
    const def = isRecord(got) ? got : undefined;
    const num = (v: unknown): number => (typeof v === 'number' ? v : 1);
    this.audio?.pause();
    this.audio = new Audio(url);
    this.audio.volume = Math.max(0, Math.min(1, this.volume * num(def?.volume)));
    this.audio.playbackRate = Math.max(0.1, this.rate * num(def?.rate));
    void this.audio.play().catch(() => {});
  }

  // ---- time ----

  /** Frames a second of what is playing. */
  private fps(): number {
    const fx = this.pick.fx;
    if (this.tab === 'fx') return isEffectName(fx) ? EFFECTS[fx].fps : 12;
    const e = this.catalogue.clips.find(x => `${x.json}#${x.clip}` === this.pick.anims);
    const clip = e && assetData<JsonObject>(e.json)?.[e.clip];
    return isRecord(clip) && typeof clip.fps === 'number' && clip.fps > 0 ? clip.fps : 10;
  }

  /** Pause and move one frame forward or back. */
  private nudge(by: number): void {
    const per = STEP_HZ / this.fps();
    this.paused = true;
    this.t = Math.max(0, (Math.floor(this.t / per + 1e-6) + by) * per);
    this.buildRight();
  }

  update(): void {
    if (this.tab === 'play') {
      const now = readControls();
      this.pending = this.pending ? mergeControls(this.pending, now) : now;
      if (this.paused) return;
      for (this.owed += Math.min(1, this.speed); this.owed >= 1; this.owed--) this.stepGround();
      return;
    }
    if (!this.paused) this.t += this.speed;
    const tap = tapped();
    if (tap && this.tab === 'sprites') {
      const hit = this.tiles.find(r => tap.x >= r.x && tap.y >= r.y && tap.x < r.x + r.w && tap.y < r.y + r.h);
      if (hit) this.select('sprites', hit.key);
    }
  }

  // ---- drawing ----

  /** The part of the screen between the two panels, in game pixels. */
  private stage(): { x: number; y: number; w: number; h: number } {
    const cv = document.getElementById('game')?.getBoundingClientRect();
    if (!cv || !cv.width) return { x: 0, y: 0, w: view.w, h: H };
    const k = view.w / cv.width;
    const x0 = Math.max(0, (LEFT_W - cv.left) * k), x1 = Math.min(view.w, (window.innerWidth - RIGHT_W - cv.left) * k);
    return x1 - x0 < 64 ? { x: 0, y: 0, w: view.w, h: H } : { x: Math.round(x0), y: 0, w: Math.round(x1 - x0), h: H };
  }

  /** The zoom to draw at: the chosen one, or the largest whole one that fits a w by h thing on the stage. */
  private zoomFor(w: number, hgt: number): number {
    if (this.zoom) return this.zoom;
    const s = this.stage();
    return Math.max(1, Math.min(6, Math.floor(Math.min((s.w - 16) / w, (s.h - 56) / hgt))));
  }

  private drawBackground(c: Ctx, z: number, ox: number, oy: number): void {
    if (this.bg === 'dark' || this.bg === 'light') { c.fillStyle = this.bg === 'dark' ? '#1f252c' : '#fff6e6'; c.fillRect(0, 0, view.w, H); return; }
    const size = this.bg === 'grass' ? TILE * z : 8 * z;
    for (let y = ((oy % size) + size) % size - size; y < H; y += size) for (let x = ((ox % size) + size) % size - size; x < view.w; x += size) {
      if (this.bg === 'grass') {
        const img = assetImage('tiles/cobble.png'); // plain grass is tile 0 of every atlas
        if (img) c.drawImage(img, 0, 0, TILE, TILE, x, y, size, size);
      } else {
        c.fillStyle = (Math.round((x - ox) / size) + Math.round((y - oy) / size)) % 2 ? '#3a3340' : '#2a2230';
        c.fillRect(x, y, size, size);
      }
    }
  }

  /** A cross on a point, in screen game pixels, so it stays one pixel thin at any zoom. */
  private cross(c: Ctx, x: number, y: number, color = '#ff3b6b'): void {
    c.fillStyle = color;
    c.fillRect(Math.round(x) - 4, Math.round(y), 9, 1);
    c.fillRect(Math.round(x), Math.round(y) - 4, 1, 9);
  }

  private box(c: Ctx, x: number, y: number, w: number, hgt: number): void {
    c.strokeStyle = 'rgba(255, 227, 122, 0.7)';
    c.lineWidth = 1;
    c.strokeRect(Math.round(x) + 0.5, Math.round(y) + 0.5, Math.round(w) - 1, Math.round(hgt) - 1);
  }

  private info: string[] = [];
  private notes: Array<{ text: string; x: number; y: number }> = [];

  draw(c: Ctx): void {
    this.info = [];
    this.notes = [];
    this.tiles = [];
    const s = this.stage(), cx = Math.round(s.x + s.w / 2), cy = Math.round(s.y + s.h / 2) + 10;
    if (this.tab === 'play') { this.onStage(c, s, () => this.ground?.scene.draw(c)); return; }
    if (this.tab === 'sprites') this.drawSprites(c, s, cx, cy);
    else if (this.tab === 'anims') this.drawAnim(c, cx, cy);
    else if (this.tab === 'fx') this.drawEffect(c, cx, cy);
    else if (this.tab === 'models') this.drawModel(c, cx, cy);
    else { this.drawBackground(c, 1, 0, 0); this.drawSound(); }
  }

  /** Draw the play scene between the panels: for as long as it draws, the screen is as wide as the stage. */
  private onStage(c: Ctx, s: { x: number; w: number }, draw: () => void): void {
    const full = view.w;
    c.save();
    c.beginPath();
    c.rect(s.x, 0, s.w, H);
    c.clip();
    c.translate(s.x, 0);
    view.w = s.w;
    try { draw(); } finally { view.w = full; c.restore(); }
  }

  /**
   * A model file: the model turning, each face wearing its piece of the sprite, or (`fitted`) its sprite with the
   * model's edges drawn over it as the stage sees them from the front, where every corner lands on its own pixel.
   * Drawn with the canvas, not the stage, so it shows the file as it is.
   */
  private drawModel(c: Ctx, cx: number, cy: number): void {
    const [path, shape] = this.pick.models.split('#'), e = this.catalogue.models.find(m => m.path === path);
    const file = e && assetModel(e.sprite), m = file?.shapes[Number(shape) || 0], img = e && assetImage(e.sprite);
    this.drawBackground(c, 1, 0, 0);
    if (!e || !file || !m || !img) { if (e) this.info.push(`${e.path}: not loaded`); return; }
    // the foot point the model was fitted to: a corner at (X, Y, H) lands on the sprite's pixel (fx + X, fy - Y - H)
    const all = [...m.faces, ...m.windows], [fx, fy] = m.foot ?? [img.width / 2, img.height];
    const z = this.zoomFor(img.width * 1.4, img.height + 40);
    const lx = Math.round(cx - img.width * z / 2), ty = Math.round(cy - img.height * z / 2);
    if (this.fitted) {
      c.imageSmoothingEnabled = false;
      c.drawImage(img, lx, ty, img.width * z, img.height * z);
      c.strokeStyle = 'rgba(255, 227, 122, 0.8)'; c.lineWidth = 1;
      for (const f of all) {
        const [p0, p1, p2, p3] = f.p, on = (p: V): readonly [number, number] => [lx + (fx + p[0]) * z, ty + (fy - p[1] - p[2]) * z];
        c.beginPath(); c.moveTo(...on(p0)); for (const p of [p1, p3, p2]) c.lineTo(...on(p)); c.closePath(); c.stroke();
      }
      this.cross(c, lx + fx * z, ty + fy * z);
    } else {
      // the turning model: from the stage's own angle, faces far to near
      const a = this.t * 0.012, ca = Math.cos(a), sa = Math.sin(a), sp = Math.sin(PITCH * Math.PI / 180), cp = Math.cos(PITCH * Math.PI / 180);
      const ox = lx + fx * z, oy = ty + fy * z;
      const at = (p: V): [number, number, number] => {
        const x = p[0] * ca - p[1] * sa, y = p[0] * sa + p[1] * ca;
        return [ox + x * z, oy - (y * sp + p[2] * cp) * z, y * cp - p[2] * sp];
      };
      const faces = all.map(f => ({ f, q: eachCorner(f.p, at) })).sort((u, v) => (v.q[0][2] + v.q[3][2]) - (u.q[0][2] + u.q[3][2]));
      for (const { f, q } of faces) for (const t of [[0, 1, 2], [2, 1, 3]] as const) this.texTri(c, f, q, t);
    }
    this.info.push(`${e.path}${file.shapes.length > 1 ? `, shape ${Number(shape) || 0} of ${file.shapes.length}` : ''}`, `${m.faces.length} faces${m.windows.length ? `, ${m.windows.length} windows lit at night` : ''}`, `made from ${e.sprite}${file.hinge !== undefined ? `, hinges ${file.hinge}px up its trunk` : ''}`);
  }

  /** One triangle of a face, wearing its piece of the picture, darkened or lightened by the face's shade. */
  private texTri(c: Ctx, f: Face, q: Four<[number, number, number]>, t: readonly [Corner, Corner, Corner]): void {
    const [i, j, k] = t, img = assetImage(f.tex ?? this.catalogue.models.find(m => m.path === this.pick.models.split('#')[0])?.sprite ?? '');
    if (!img) return;
    const [x0, y0] = q[i], [x1, y1] = q[j], [x2, y2] = q[k], [u0, v0] = f.uv[i], [u1, v1] = f.uv[j], [u2, v2] = f.uv[k];
    const d = (u1 - u0) * (v2 - v0) - (u2 - u0) * (v1 - v0);
    if (Math.abs(d) < 1e-6 || Math.abs((x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)) < 0.01) return;
    const A = ((x1 - x0) * (v2 - v0) - (x2 - x0) * (v1 - v0)) / d, B = ((y1 - y0) * (v2 - v0) - (y2 - y0) * (v1 - v0)) / d;
    const C = ((x2 - x0) * (u1 - u0) - (x1 - x0) * (u2 - u0)) / d, D = ((y2 - y0) * (u1 - u0) - (y1 - y0) * (u2 - u0)) / d;
    c.save();
    c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.lineTo(x2, y2); c.closePath(); c.clip();
    c.transform(A, B, C, D, x0 - A * u0 - C * v0, y0 - B * u0 - D * v0);
    c.drawImage(img, 0, 0);
    c.restore();
    if (f.shade !== 1) {
      c.fillStyle = f.shade < 1 ? `rgba(20, 16, 30, ${Math.min(0.8, 1 - f.shade)})` : `rgba(255, 246, 220, ${Math.min(0.5, f.shade - 1)})`;
      c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.lineTo(x2, y2); c.closePath(); c.fill();
    }
  }

  private drawSprites(c: Ctx, s: { x: number; y: number; w: number; h: number }, cx: number, cy: number): void {
    const key = this.pick.sprites;
    if (key.endsWith('/*')) {
      // a whole folder, laid out in rows; a click on one opens it
      const all = this.catalogue.sprites.filter(e => `${e.group}/*` === key).flatMap(e => { const img = drawable(e.path); return img ? [{ e, img }] : []; });
      const gap = 6;
      const layout = (z: number): { rows: Array<typeof all>; height: number } => {
        let line: typeof all = [];
        const rows = [line];
        let x = 0, height = 0, tall = 0;
        for (const it of all) {
          if (x > 0 && x + it.img.width > (s.w - 16) / z) { line = []; rows.push(line); height += tall + gap; x = 0; tall = 0; }
          line.push(it); x += it.img.width + gap; tall = Math.max(tall, it.img.height);
        }
        return { rows, height: height + tall };
      };
      let z = this.zoom || 4;
      while (!this.zoom && z > 1 && layout(z).height > (s.h - 56) / z) z--;
      const { rows, height } = layout(z);
      this.drawBackground(c, z, cx, cy);
      let y = Math.max(s.y + 40, cy - Math.round(height * z / 2));
      for (const r of rows) {
        const width = r.reduce((w, it) => w + it.img.width + gap, -gap), tall = Math.max(0, ...r.map(it => it.img.height));
        let x = cx - Math.round(width * z / 2);
        for (const it of r) {
          const d = it.img, p = d.pad, w = d.width * z, hh = d.height * z;
          c.drawImage(d.img, x - p * z, y + (tall * z - hh) - p * z, w + 2 * p * z, hh + 2 * p * z);
          this.tiles.push({ key: it.e.path, x, y, w, h: tall * z });
          x += w + gap * z;
        }
        y += (tall + gap) * z;
      }
      this.info = [`assets/${key.slice(0, -1)}`, `${all.length} sprites at ${z}x`];
      return;
    }
    const img = drawable(key);
    if (!img) { this.drawBackground(c, 1, 0, 0); return; }
    const z = this.zoomFor(img.width, img.height);
    const x = cx - Math.round(img.width * z / 2), y = cy - Math.round(img.height * z / 2);
    this.drawBackground(c, z, x, y);
    c.drawImage(img.img, x - img.pad * z, y - img.pad * z, (img.width + 2 * img.pad) * z, (img.height + 2 * img.pad) * z);
    if (this.grid) {
      c.fillStyle = 'rgba(255, 227, 122, 0.55)';
      for (let gx = 0; gx <= img.width; gx += this.grid) c.fillRect(x + gx * z, y, 1, img.height * z);
      for (let gy = 0; gy <= img.height; gy += this.grid) c.fillRect(x, y + gy * z, img.width * z, 1);
    }
    this.info = [`assets/${key}`, `${img.width} by ${img.height} px at ${z}x${img.pad ? ', inked' : ''}${this.grid ? `, ${Math.floor(img.width / this.grid)} by ${Math.floor(img.height / this.grid)} cells of ${this.grid}` : ''}`];
  }

  private drawAnim(c: Ctx, cx: number, cy: number): void {
    const e = this.catalogue.clips.find(x => `${x.json}#${x.clip}` === this.pick.anims);
    const sheet = e && assetData<JsonObject>(e.json);
    if (!e || !sheet || typeof sheet.cell !== 'number') { this.drawBackground(c, 1, 0, 0); return; }
    const size = sheet.cell;
    const dirs = this.dir !== 'all' && e.dirs.includes(this.dir) ? [this.dir] : e.dirs;
    const cols = Math.min(4, dirs.length), rows = Math.ceil(dirs.length / cols), gapY = 10;
    const z = this.zoomFor(cols * size, rows * (size + gapY));
    const x0 = cx - Math.round(cols * size * z / 2), y0 = cy - Math.round(rows * (size + gapY) * z / 2);
    this.drawBackground(c, z, x0, y0);
    const foot = footOf(sheet);
    let shown = '';
    dirs.forEach((dir, i) => {
      const x = x0 + (i % cols) * size * z, y = y0 + Math.floor(i / cols) * (size + gapY) * z;
      const f = clipFrame(sheet, e.clip, dir, Math.floor(this.t), STEP_HZ);
      const img = f && drawable(f.sheet);
      if (f && img) c.drawImage(img.img, f.sx + img.pad, f.sy + img.pad, f.size, f.size, x + f.pad * z, y + f.pad * z, f.size * z, f.size * z);
      if (f) shown = `frame ${f.frame + 1} of ${f.frames}`;
      if (this.marks) {
        this.box(c, x, y, size * z, size * z);
        if (foot) {
          this.cross(c, x + foot.x * z, y + foot.y * z);
          // a monster's sheet also gets the two boxes the rules give every monster: its feet (yellow) and its hurt box (orange)
          if (e.json.startsWith('monsters/')) {
            const at = (b: { halfW: number; halfD: number }, color: string): void => {
              c.strokeStyle = color;
              c.strokeRect(x + (foot.x - b.halfW) * z + 0.5, y + (foot.y - b.halfD) * z + 0.5, b.halfW * 2 * z - 1, b.halfD * 2 * z - 1);
            };
            at(MONSTER_FEET, '#ffe37a'); at(MONSTER_BODY, '#ff7a3c');
          }
        }
      }
      this.notes.push({ text: dir, x: x + size * z / 2, y: y + size * z + 9 });
    });
    this.info = [`${e.name}  (assets/${e.json})`, `${shown} at ${this.fps()} fps, ${size}px cell at ${z}x${this.paused ? ', paused' : ''}`];
  }

  private drawEffect(c: Ctx, cx: number, cy: number): void {
    const name = this.pick.fx;
    if (!isEffectName(name)) { this.drawBackground(c, 1, 0, 0); return; }
    const d = EFFECTS[name], [anchorX, anchorY] = anchorOf(d);
    // leave room for the mage beside a small effect
    const z = this.zoomFor(Math.max(d.frameWidth, 96), Math.max(d.frameHeight, 96));
    // the frame box is centred on the stage; (ax, ay) is where the anchor lands
    const ax = cx + Math.round((anchorX - d.frameWidth / 2) * z), ay = cy + Math.round((anchorY - d.frameHeight / 2) * z);
    this.drawBackground(c, z, ax, ay);
    const cycle = d.loop ? fxSteps(name) : fxSteps(name) + GAP;
    const t = Math.floor(this.t) % Math.max(1, cycle);
    const names = [name, ...[...this.along].filter(isEffectName)];
    const layer = (which: string): void => {
      for (const n of names) {
        if (EFFECTS[n].layer !== which && !(which === 'front' && EFFECTS[n].layer !== 'behind')) continue;
        if (!EFFECTS[n].loop && t >= fxSteps(n)) continue; // played through: wait for the next round
        drawFrame(c, n, fxFrame({ name: n, t }), 0, 0, this.flip, this.angle * Math.PI / 180);
      }
    };
    c.save();
    c.translate(ax, ay);
    c.scale(z, z);
    layer('behind');
    if (this.stand !== 'none') this.drawStandIn(c);
    layer('front');
    c.restore();
    if (this.marks) {
      if (!this.angle) this.box(c, ax - (this.flip ? d.frameWidth - anchorX : anchorX) * z, ay - anchorY * z, d.frameWidth * z, d.frameHeight * z);
      this.cross(c, ax, ay);
    }
    const shown = !d.loop && t >= fxSteps(name) ? 'between plays' : `frame ${fxFrame({ name, t }) + 1} of ${d.frames}`;
    this.info = [`${name}  (assets/${d.file})`, `${shown} at ${d.fps} fps, ${d.loop ? 'loops' : 'plays once'}, draws ${d.layer}, ${d.frameWidth} by ${d.frameHeight} px at ${z}x${this.paused ? ', paused' : ''}`];
  }

  /** The mage standing where a caster or target would be: feet on the anchor, or staff tip on it. */
  private drawStandIn(c: Ctx): void {
    const e = this.catalogue.clips.find(x => x.clip === 'idle') ?? this.catalogue.clips[0];
    const sheet = e && assetData<JsonObject>(e.json);
    const f = sheet && clipFrame(sheet, e.clip, e.dirs.includes('south') ? 'south' : e.dirs[0] ?? 'south', 0, STEP_HZ);
    const foot = sheet && footOf(sheet);
    if (!f || !foot) return;
    const fx = this.stand === 'staff' ? (this.flip ? STAFF_X : -STAFF_X) : 0, fy = this.stand === 'staff' ? STAFF_H : 0;
    cell(c, f.sheet, f.sx, f.sy, f.size, f.size, fx - foot.x + f.pad, fy - foot.y + f.pad);
  }

  private drawSound(): void {
    const e = this.catalogue.sounds.find(x => x.name === this.pick.sounds);
    this.info = e ? [e.name, e.files.map(f => `assets/${f}`).join(', ')] : ['No sounds yet'];
  }

  drawText(c: Ctx): void {
    const s = this.stage();
    if (this.tab === 'play') {
      this.onStage(c, s, () => this.ground?.scene.drawText(c));
      if (this.paused || this.speed < 1) label(c, this.paused ? 'paused' : `${this.speed}x speed`, s.x + s.w - 8, 16, { align: 'right', outline: true, size: 16, color: 'highlight' });
      return;
    }
    this.info.forEach((line, i) => label(c, line, s.x + s.w / 2, 18 + i * 14, { align: 'center', outline: true, size: i ? 12 : 16 }));
    for (const n of this.notes) label(c, n.text, n.x, n.y, { align: 'center', outline: true, size: 12 });
    const dirty = Object.keys(this.dirty());
    if (dirty.length) label(c, `unsaved tweaks: ${dirty.join(', ')}`, s.x + s.w / 2, H - 8, { align: 'center', outline: true, size: 12, color: 'highlight' });
  }
}
