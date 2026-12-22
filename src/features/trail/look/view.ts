// How the last mage's trail shows (../rules/trail.ts). An old spell is drawn out of the particles its own element makes a
// wall's pillar of (spellBuilder.ts), laid out in the shape she cast, with the same old magic drifting off every one;
// her ball of fire and her seal have looks of their own (look.ts). When a spell of the mage's lands on one
// without being the same, the parts of what he cast hang over his head for a moment, the right ones lit and the wrong ones
// dimmed and struck through, so he can work out the rest. Answering one starts a scene: she stands there and talks
// (`takeMemory`, which the play scene opens as a cutscene, scenes/overlays/cutscene.ts). The World says which stand; this holds only what is showing.
import { assetData } from '../../../engine/assets';
import { cell, type Ctx } from '../../../engine/gfx';
import { echoAt, echoDone, echoesIn } from '../rules/echoes';
import { ECHOES, echoRow, type EchoRow } from '../rules/tables';
import { matchOf } from '../rules/trail';
import { RUNES } from '../../../game/data/runes';
import { spellFor, spellRow } from '../../../game/data/spells';
import type { GameEvent } from '../../../game/events';
import { areaHere } from '../../../game/here';
import { lines } from '../../../game/script';
import type { World } from '../../../game/world';
import { STEP_HZ } from '../../../game/clock';
import type { Ghost, MemoryScene } from '../../../scenes/overlays/cutscene';
import type { ParticleFx } from '../../../scenes/particleFx';
import type { Mark } from '../../../scenes/requestView';
import { pillarLook } from '../../../scenes/spellBuilder';
import { iconCentred, kitColor } from '../../../scenes/ui';
import type { FeatureView } from '../../kinds';

/** Her folder under assets/characters/, and her row of assets/audio/voices.json. */
export const LAST_MAGE = 'last-mage';
/** What she says at each old spell, by its id: an entry of the script each. */
const MEMORIES: Record<string, string[]> = Object.fromEntries(ECHOES.map(e => [e.id, lines(`memory.${e.id}`)]));

/** How long the answer to a wrong spell shows, and the wait before she appears, in steps. */
const TOLD = 150, WAIT = 70;
/** How high the ball of fire hangs, and how high over his feet the answer does. */
const FIRE_H = 24, TOLD_H = 58;
/** From one part of the answer to the next, in pixels. */
const APART = 30;

export class TrailView implements FeatureView {
  private told: { echo: string; cast: string; t: number } | null = null;
  private memory: { echo: string; x: number; y: number; t: number } | null = null;

  /** Nothing follows him into a new area. */
  clear(): void { this.told = null; this.memory = null; }

  onEvents(events: readonly GameEvent[], parts: ParticleFx): void {
    for (const e of events) {
      if (e.type === 'echo-struck') {
        this.told = { echo: e.echo, cast: e.cast, t: 0 };
      } else if (e.type === 'echo-answered') {
        const row = echoRow(e.echo), fall = lookOf(e.echo)?.fall;
        if (!e.seal && fall) for (const p of row.parts) parts.parts.start(fall, { hit: { kind: 'fixed', x: e.x + p.dx, y: e.y + p.dy, h: 0 } }, 1, 0, 0);
        this.told = null;
        // she stands where a lesson stood, and beside the seal, which is still there
        this.memory = { echo: e.echo, x: e.x - (e.seal ? row.box.halfW + 20 : 0), y: e.y, t: 0 };
      }
    }
  }

  /** One step: every old spell here goes on for another, and what is showing ages. */
  step(world: World, parts: ParticleFx): void {
    if (this.told && ++this.told.t >= TOLD) this.told = null;
    if (this.memory) this.memory.t++;
    for (const e of echoesIn(world, world.mage.area)) {
      const at = echoAt(e, areaHere(world)), done = echoDone(world, e.id), { look, keys } = heldAs(e);
      if (e.seal) parts.hold(`echo:${e.id}:${done ? 'held' : 'crack'}`, done ? 'seal-held' : 'seal-crack', at.x, at.y);
      e.parts.forEach((p, i) => {
        const key = keys[i], x = at.x + p.dx, y = at.y + p.dy;
        if (!key) return;
        if (e.shape === 'bolt') parts.hold(key.part, 'old-fire', x, y, FIRE_H);
        // a fading seal has only half its ring left
        else if (look && (!e.seal || done || i % 2 === 0)) parts.parts.hold(key.part, look.stand, { x, y, h: 0 });
        if (!e.seal && i % 4 === 0) parts.hold(key.old, 'old-magic', x, y);
      });
    }
  }

  /** The scene waiting to play, once the burst has had its moment: which old spell, and where she stands. It is handed over once. */
  takeMemory(): MemoryScene | null {
    const m = this.memory;
    if (!m || m.t < WAIT) return null;
    this.memory = null;
    return { x: m.x, y: m.y, lines: [...(MEMORIES[m.echo] ?? [])], speaker: LAST_MAGE, draw: drawLastMage, face: lastMageFace };
  }

  /** The answer to a wrong spell, over the head of the mage who cast it. */
  marks(world: World): Mark[] {
    const told = this.told;
    if (!told) return [];
    const left = [...matchOf(echoRow(told.echo), told.cast).runes], cast = spellRow(told.cast), right = matchOf(echoRow(told.echo), told.cast);
    const parts = cast.runes.map(r => {
      const i = left.indexOf(r);
      if (i >= 0) left.splice(i, 1);
      return { icon: `${RUNES.find(x => x.id === r)?.icon ?? ''}_30`, right: i >= 0 };
    });
    parts.push({ icon: `shape_${cast.shape.kind}`, right: right.shape });
    const x = Math.round(world.mage.x), y = Math.round(world.mage.y), up = Math.min(1, told.t / 10), a = Math.min(1, (TOLD - told.t) / 20);
    return [{ x, y, draw: c => parts.forEach((p, i) => drawPart(c, p.icon, p.right, x + Math.round((i - (parts.length - 1) / 2) * APART), y - TOLD_H - Math.round(up * 8), a)) }];
  }
}

/** assets/characters/last-mage/last-mage.json */
interface Clip { sheet: string; frames: number; fps: number }
interface LastMageSheet { cell: number; foot: { x: number; y: number }; talk: Clip; wait: Clip }

/** Her as a memory: see-through, a little off the ground and swaying, a hand going while she talks and a foot tapping while she waits for him to read. */
function drawLastMage(c: Ctx, g: Ghost): void {
  const s = assetData<LastMageSheet>('characters/last-mage/last-mage.json');
  if (!s || g.shown <= 0) return;
  const clip = g.talking ? s.talk : s.wait, frame = Math.floor(g.been * clip.fps / STEP_HZ) % clip.frames;
  c.globalAlpha = 0.82 * g.shown;
  cell(c, clip.sheet, frame * s.cell, 0, s.cell, s.cell, Math.round(g.x) - s.foot.x, Math.round(g.y) - s.foot.y - 3 + Math.round(Math.sin(g.t / 26) * 1.4));
  c.globalAlpha = 1;
}

/** Her face for the talk box, as solid as anyone's: the top of her standing picture. */
export function lastMageFace(c: Ctx, x: number, y: number): void {
  const s = assetData<LastMageSheet>('characters/last-mage/last-mage.json');
  if (s) cell(c, s.wait.sheet, s.foot.x - 24, s.foot.y - 47, 48, 48, x, y);
}

/** The pillar an old spell's element makes, whatever shape she cast it in: the greater one, bigger than the mage's own. */
function lookOf(id: string): ReturnType<typeof pillarLook> {
  const runes = echoRow(id).runes, wall = spellFor(runes.length === 1 ? [...runes, ...runes] : runes, 'wall');
  return wall ? pillarLook(wall.id) : undefined;
}

/** What every step needs to hold an old spell: its pillar, and the names its parts and the magic drifting off them are held by. Worked out once. */
interface Held { look: ReturnType<typeof pillarLook>; keys: ReadonlyArray<{ part: string; old: string }> }
const held = new Map<string, Held>();
function heldAs(e: EchoRow): Held {
  let h = held.get(e.id);
  if (!h) held.set(e.id, h = { look: lookOf(e.id), keys: e.parts.map((_, i) => ({ part: `echo:${e.id}:${i}`, old: `echo:${e.id}:${i}:old` })) });
  return h;
}

/** One part of the answer: lit on a gold disc when it is right, dim and struck through when it is not. */
function drawPart(c: Ctx, name: string, right: boolean, x: number, y: number, a: number): void {
  c.globalAlpha = a;
  c.fillStyle = kitColor('ink');
  c.beginPath(); c.arc(x, y, 14, 0, Math.PI * 2); c.fill();
  c.fillStyle = right ? '#ffe37a' : '#54435a';
  c.beginPath(); c.arc(x, y, 12.5, 0, Math.PI * 2); c.fill();
  c.globalAlpha = a * (right ? 1 : 0.55);
  iconCentred(c, name, x, y);
  c.globalAlpha = a;
  if (!right) {
    for (const [color, w] of [[kitColor('ink'), 5], [kitColor('hp', '#c8352f'), 3]] as const) {
      c.strokeStyle = color; c.lineWidth = w;
      c.beginPath(); c.moveTo(x - 8, y + 8); c.lineTo(x + 8, y - 8); c.stroke();
    }
  }
  c.globalAlpha = 1;
}
