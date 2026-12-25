// The lab's test ground as it is played: a play scene over a World of its own (playground.ts lays it out), stepped with
// the game's keys and with the presses of a spell picked from the list, slowed or paused as the lab is. lab.ts owns one
// and shows it on the Test ground tab; the switches in the panel are this object's own fields.
import type { Ctx } from '../../engine/gfx';
import { STEP_HZ } from '../../game/clock';
import { findSpell, spellRow } from '../../game/data/spells';
import type { Intent } from '../../game/intent';
import { readControls, type Controls } from '../../scenes/controls';
import { rowShapes } from '../../scenes/layout';
import { PlayScene } from '../../scenes/play';
import { isBurstName, isSteadyName } from '../../scenes/worldRecipes';
import { formatEvent } from '../ascii';
import { h } from './dom';
import { mergeControls, newRange, spellPresses, tendRange, type Range } from './playground';

/** What the list calls a world effect (`fx:campfire`) and the heading over a shape's spells (`shape:ring`). Any other key is a spell's id. */
export const FX = 'fx:', SHAPE = 'shape:';

/** How many events the panel keeps: a wide spell reports one for everything it lands on, and its cast should still be there. */
const LOG = 40;

export class TestGround {
  /** Its own play scene and World, apart from the game the lab was opened over. Made when the tab first opens. */
  private made: { scene: PlayScene; range: Range } | null = null;
  /** Mana never runs out. */
  mana = true;
  /** Targets that die, and a villager that is healed, come back after a moment. */
  respawn = true;
  /** Draw the hitboxes and reaches (scenes/devBoxes.ts) over the world. */
  boxes = false;
  /** Draw where the picked spell would land if he cast it now. */
  area = true;
  /** The picked spell, for its area. */
  spell = '';
  /** Called when he casts a spell, by whatever keys or buttons, with its id: the panel shows the spell last cast. */
  onCast: (spell: string) => void = () => undefined;
  /** The last few events, newest last. */
  log: string[] = [];
  /** The log in the panel. */
  readonly logEl = h('pre', { style: 'white-space: pre-wrap; margin: 4px 0; min-height: 11em' });
  /** The picked world effect, or '' while a spell or nothing is picked. */
  private effect = '';
  /** Steps since the picked effect started, to replay a burst. */
  private fxT = 0;
  /** Presses waiting to be played, one a step (a spell button's runes and cast). */
  private queue: Intent[] = [];
  /** Keys read since the game last took a step (in slow motion it takes fewer steps than the keys are read). */
  private pending: Controls | null = null;
  private owed = 0;

  get scene(): PlayScene | null { return this.made?.scene ?? null; }

  /** The tab is opened on an entry of its list, or on the one it had. `picked`: it was picked just now, so a spell is cast. An effect plays beside the mage for as long as it is the one picked. */
  open(key: string, picked: boolean): void {
    if (!this.made) this.reset();
    this.effect = key.startsWith(FX) ? key.slice(FX.length) : '';
    this.fxT = 0;
    if (picked && !this.effect && !key.startsWith(SHAPE)) this.queue.push(...spellPresses(spellRow(key)));
  }

  /** Start afresh. */
  reset(): void {
    const { world, range } = newRange();
    this.made = { scene: new PlayScene(world, { keep: false }), range };
    this.queue = [];
    this.pending = null;
    this.log = [];
    this.logEl.textContent = '';
  }

  /** This step's keys and clicks. The spell row can be clicked, as in the game. */
  private read(): Controls {
    return readControls({ use: false, clear: false, fan: null, row: this.made && rowShapes(this.made.scene.world) });
  }

  /** Read the keys, 60 times a second, and take the game steps that are due: fewer than one each time in slow motion, none while paused. */
  update(speed: number, paused: boolean): void {
    const now = this.read();
    this.pending = this.pending ? mergeControls(this.pending, now) : now;
    if (paused) return;
    for (this.owed += Math.min(1, speed); this.owed >= 1; this.owed--) this.step();
  }

  /** One step of the game, with the keys read since its last step and any queued spell presses. */
  step(): void {
    const g = this.made;
    if (!g) return;
    let controls = this.pending ?? this.read();
    this.pending = null;
    const queued = g.scene.overlays.open ? undefined : this.queue.shift();
    if (queued) controls = { ...controls, intent: { ...controls.intent, rune: queued.rune ?? controls.intent.rune, cast: queued.cast || controls.intent.cast, ...(queued.shape ? { shape: queued.shape } : {}) } };
    const events = g.scene.step(controls);
    this.playEffect(g.scene);
    tendRange(g.scene.world, g.range, this);
    for (const e of events) if (e.type === 'spell-cast' && e.actor === g.scene.world.mage.id) this.onCast(e.spell);
    if (!events.length) return;
    this.log.push(...events.map(e => `${g.scene.world.step}: ${formatEvent(e)}`.slice(0, 110)));
    this.log.splice(0, Math.max(0, this.log.length - LOG));
    this.logEl.textContent = this.log.join('\n');
  }

  /** Press the key that shows the state and the events over the game. */
  pressDebug(): void { this.pending = { ...(this.pending ?? this.read()), debug: true }; }

  /** The picked world effect, a little east of the mage and as high as a hit: a burst every 1.5 s, a steady one held. */
  private playEffect(scene: PlayScene): void {
    const name = this.effect, m = scene.world.mage;
    if (isBurstName(name)) { if (this.fxT++ % Math.round(1.5 * STEP_HZ) === 0) scene.looks.particles.burst(name, m.x + 36, m.y, 16); }
    else if (isSteadyName(name)) scene.looks.particles.hold(`lab:${name}`, name, m.x + 36, m.y, 8);
  }

  draw(c: Ctx): void {
    if (!this.made) return;
    this.made.scene.showBoxes = this.boxes;
    this.made.scene.showArea = (this.area && findSpell(this.spell)?.shape) || null;
    this.made.scene.draw(c);
  }
  drawText(c: Ctx): void { this.made?.scene.drawText(c); }
}
