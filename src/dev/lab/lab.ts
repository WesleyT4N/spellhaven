// The asset lab: one place to look at every sprite, character animation, spell effect and sound the game
// ships, played on the game's own canvas, and to tweak the numbers beside them (timing, anchor points, layers,
// volumes) and write them back to the JSON files under assets/. Dev build only: F2, or open the page at #lab.
//
// Nothing here names an asset. The four lists come from the asset registry (see catalogue.ts), and the editor
// shows whatever fields an entry has, so new art, new effects and new fields appear without touching this file.
// Tweaks change the very objects the game reads, so they also show in play until the page reloads.
// This file is the lab's settings, its two panels and its test ground; what it draws between the panels is stage.ts.
import { assetData, assetDataPaths, assetImage, assetModel, assetPaths, assetUrl, inkImages, inkIsOn, setInk } from '../../engine/assets';
import type { InkRule } from '../../engine/ink';
import { H, TILE, type Ctx } from '../../engine/gfx';
import { tapped } from '../../engine/input';
import { SHAPES, everySpell, findSpell, spellRow } from '../../game/data/spells';
import type { Intent } from '../../game/intent';
import { readControls, type Controls } from '../../scenes/controls';
import { DEV_BOX_LEGEND } from '../../scenes/devBoxes';
import { PlayScene } from '../../scenes/play';
import { formatEvent } from '../ascii';
import { mergeControls, newRange, spellPresses, tendRange, type Range } from './playground';
import { STEP_HZ } from '../../game/clock';
import { EFFECTS, isEffectName } from '../../game/fx';
import type { Scene } from '../../scenes/scene';
import { label } from '../../scenes/ui';
import { BURSTS, STEADY, isBurstName, isSteadyName } from '../../scenes/worldRecipes';
import { spellSounds } from '../../scenes/sound';
import {
  buildCatalogue, changes, effectProblems, fields, getAt, restore, setAt,
  type Catalogue, type Json, type Path,
} from './catalogue';
import { button, check, choice, h, row, targetOf } from './dom';
import { drawTab, fpsOf, onStage, stageRect, type Background, type Shown } from './stage';
import { isRecord } from '../../guards';

export const TABS = ['sprites', 'anims', 'fx', 'models', 'sounds', 'play'] as const;
export type Tab = typeof TABS[number];
const TAB_NAMES: Record<Tab, string> = { sprites: 'Sprites', anims: 'Animations', fx: 'Effects', models: 'Models', sounds: 'Sounds', play: 'Test ground' };
const INK_JSON = 'ink.json';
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

  /** Pause and move one frame forward or back. */
  private nudge(by: number): void {
    const per = STEP_HZ / fpsOf(this);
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
      const hit = this.shown.tiles.find(r => tap.x >= r.x && tap.y >= r.y && tap.x < r.x + r.w && tap.y < r.y + r.h);
      if (hit) this.select('sprites', hit.key);
    }
  }

  // ---- drawing (stage.ts) ----

  /** What the last drawing showed: its lines of text, and where each sprite of a folder landed, for a click. */
  private shown: Shown = { info: [], notes: [], tiles: [] };

  draw(c: Ctx): void {
    this.shown = { info: [], notes: [], tiles: [] };
    if (this.tab === 'play') onStage(c, stageRect(), () => this.ground?.scene.draw(c));
    else this.shown = drawTab(c, this);
  }

  drawText(c: Ctx): void {
    const s = stageRect();
    if (this.tab === 'play') {
      onStage(c, s, () => this.ground?.scene.drawText(c));
      if (this.paused || this.speed < 1) label(c, this.paused ? 'paused' : `${this.speed}x speed`, s.x + s.w - 8, 16, { align: 'right', outline: true, size: 16, color: 'highlight' });
      return;
    }
    this.shown.info.forEach((line, i) => label(c, line, s.x + s.w / 2, 18 + i * 14, { align: 'center', outline: true, size: i ? 12 : 16 }));
    for (const n of this.shown.notes) label(c, n.text, n.x, n.y, { align: 'center', outline: true, size: 12 });
    const dirty = Object.keys(this.dirty());
    if (dirty.length) label(c, `unsaved tweaks: ${dirty.join(', ')}`, s.x + s.w / 2, H - 8, { align: 'center', outline: true, size: 12, color: 'highlight' });
  }
}
