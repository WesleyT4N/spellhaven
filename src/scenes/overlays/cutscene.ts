// Cutscenes: the HUD goes, the camera leaves the view of play for a shot of its own (shots.ts), and a few lines show in
// the talk box's frame one at a time, each with its own shot, before the camera comes back to the mage. The world waits
// meanwhile, as under any overlay, but the wind, the water and what burns go on. The play scene opens one for every
// page of the story (a new game, his first step into the tower, the morning of a defense day) and for the signs of a
// defense night at the east gate (the scouts, and the raid gathering at dusk).
//
// Whoever is seen there is not in the World: they are stand-ins this overlay hands the play scene to draw with
// the rest (PlayScene.cut), gone again when it closes. Nothing here changes the game.
//
// `MemoryOverlay` is the same with someone who is only a memory (`MemoryScene`: the last mage at one of her old
// spells, features/trail/): she comes into sight as the camera arrives, says her lines in her own babble voice as
// they type out with her face beside them, and fades as the view goes back. `SpokenOverlay`, which it is made of, is a scene in
// which several people talk, each in the talk box's frame as they would to the mage (`Film`: the supper in the square, features/supper/).
import { H, view, type Ctx } from '../../engine/gfx';
import type { Actor } from '../../game/actors';
import type { UiInput } from '../controls';
import { nextHint } from '../menu';
import { Rig, type Shot } from '../shots';
import { Babbler, voiceFor } from '../sound';
import { fitWrap, label, lineH, panel, uiFont, type Rect } from '../ui';
import { drawPortrait, drawSaid, LINE_H, talkBox, TEXT_SIZE } from './talk';
import type { Overlay } from './overlay';

/** Someone who is only a memory, as the play scene draws them: where they stand, how long they have been there in steps, how far they have come into sight, 0 to 1, whether they are talking, and for how many steps they have been or not been. */
export interface Ghost { actor?: string; x: number; y: number; t: number; shown: number; talking: boolean; been: number; draw: (c: Ctx, g: Ghost) => void }
/** A scene with one: where they stand, what they say, the name over it, whose voice it is (a row of assets/audio/voices.json), how they are drawn, and their face for the talk box's portrait (48 by 48, its top left at x, y). With `actor`, they are no memory: they are that actor of the World, who talks and is drawn as solid as ever; `tall` is how many pixels taller than a person they are, for the camera. */
export interface MemoryScene { actor?: string; tall?: number; x: number; y: number; lines: readonly string[]; name: string; speaker: string; draw: Ghost['draw']; face: (c: Ctx, x: number, y: number) => void }

/** What the play scene draws for a cutscene: the camera's shot, how far the view has left the one of play for it (0 to 1), and who stands there. In a `vision` the mage is not there, and nobody has signs over their heads. */
export interface Cut { shot: Shot; away: number; extras: Actor[]; ghost?: Ghost; vision?: boolean; /** The actor who is talking now. */ speaking?: string }
/** The scene's side of it: the slot the cutscene fills while it runs. */
export interface CutHost { cut: Cut | null }

/** Someone seen in a cutscene. With `flees`, they run off that way (pixels a step) once the last line is read. */
export interface CutActor { actor: Actor; flees?: { x: number; y: number } }

/** A cutscene: its lines, the shot each is read over (the last one's for any more), and who stands there. */
export interface CutScene {
  lines: readonly string[];
  shots: readonly Shot[];
  cast?: CutActor[];
  /** How it opens: `away` waits for the camera to reach the first shot, somewhere else; `here` brings the first line in at once; `dark` comes up from black on the first shot. */
  opens: 'away' | 'here' | 'dark';
  /** The last line stays until it is read: a page of the story. Otherwise every line moves on by itself in the end. */
  waits?: boolean;
  /** It is a look in on somewhere else (vision.ts): it goes back to black instead of to the view of play. */
  vision?: boolean;
  /** It ends as such a look does, going black where it is, though the mage is in it. */
  darkens?: boolean;
}

/** Steps: the way out to a shot, before the first line when the camera has nowhere to go, coming up from black, the least a line stays, a line by itself, running off, the way back. */
const OUT = 80, SOON = 16, DARK = 70, LINE_MIN = 14, LINE_AUTO = 260, FLEE = 56, BACK = 56;
/** Steps the frame takes to rise into place and to leave, how far it rises, and how long a line takes to come in. */
const FRAME_IN = 12, FRAME_UP = 14, LINE_IN = 14;
/** The story's own lines: the most rows one takes, how far in from the frame's sides they are written, and from its top and bottom to the first row's and the last row's foot. */
const MOST = 3, SIDE = 16, TOP = 24, FOOT = 14;
const ease = (k: number): number => k * k * (3 - 2 * k);
const part = (t: number, of: number): number => Math.max(0, Math.min(1, t / of));

export class CutsceneOverlay implements Overlay {
  protected phase: 'out' | 'lines' | 'flee' | 'back' = 'out';
  /** Steps into the phase, or since the line showing came up. */
  protected t = 0;
  protected page = 0;
  private rig: Rig;
  /** Steps since it opened, how far the camera is on its way out (0 to 1, not yet eased), and where it was on that way as it turned back. */
  private age = 0; private gone = 0; private turned = 0;
  /** How far the frame is in. */
  private frame = 0;

  constructor(protected host: CutHost, protected scene: CutScene) { this.rig = new Rig(this.shot()); }

  private shot(): Shot { const s = this.scene.shots; return s[Math.min(this.page, s.length - 1)] ?? { x: 0, y: 0, zoom: 1, pitch: 36, turn: 0 }; }
  private get darkens(): boolean { return this.scene.vision === true || this.scene.darkens === true; }
  private next(phase: CutsceneOverlay['phase']): void { this.phase = phase; this.t = 0; if (phase === 'back') this.turned = this.gone; }
  /** Which line is up, or was last, from 0. */
  get at(): number { return this.page; }
  protected line(): string { return this.scene.lines[this.page] ?? ''; }
  private wait(): number { return this.scene.opens === 'away' ? OUT : this.scene.opens === 'dark' ? DARK : SOON; }

  update(ui: UiInput): 'close' | void {
    // on its first step and not before: it may have lain under another page (the day's summary), with the view as it was
    const cast = this.scene.cast ?? [], cut = this.host.cut ??= { shot: this.rig.now, away: 0, extras: cast.map(c => c.actor), ...(this.scene.vision ? { vision: true } : {}) };
    this.t++; this.age++;
    for (const c of cast) c.actor.t++;
    const press = ui.confirm || ui.tap !== null;
    if (this.phase !== 'back') this.gone = this.scene.opens === 'dark' ? 1 : part(this.age, OUT);
    // the cancel key cuts it short: straight to the way back
    if (ui.cancel && (this.phase === 'out' || this.phase === 'lines')) this.next('back');
    switch (this.phase) {
      case 'out': if (this.t >= this.wait()) this.next('lines'); break;
      case 'lines':
        if (this.lineOver(press)) {
          if (this.page + 1 < this.scene.lines.length) { this.page++; this.t = 0; this.rig.aim(this.shot()); }
          else this.next(cast.some(c => c.flees) ? 'flee' : 'back');
        }
        break;
      case 'flee':
        for (const c of cast) if (c.flees) { c.actor.state = 'approach'; c.actor.x += c.flees.x; c.actor.y += c.flees.y; }
        if (this.t >= FLEE) this.next('back');
        break;
      case 'back':
        if (!this.darkens) this.gone = this.turned * (1 - part(this.t, BACK));
        if (this.t >= BACK) { this.host.cut = null; return 'close'; }
    }
    this.frame = Math.max(0, Math.min(1, this.frame + (this.phase === 'lines' ? 1 : -1) / FRAME_IN));
    this.rig.step();
    cut.away = ease(this.gone);
  }

  /** Is the line showing done with: read and pressed past, or up long enough by itself? */
  protected lineOver(press: boolean): boolean {
    return (press && this.t >= LINE_MIN) || (this.t >= LINE_AUTO && !(this.scene.waits && this.page === this.scene.lines.length - 1));
  }

  /** Where the frame is: the talk box's place, a little lower while it comes and goes. */
  private box(c: Ctx): Rect { const b = this.place(c); return { ...b, y: b.y + Math.round((1 - ease(this.frame)) * FRAME_UP) }; }
  /** The story telling itself has no face and no name to show, so its frame is the talk box's width and stands at its foot, and is only as tall as the longest of its lines needs: it keeps its size from the first line to the last. */
  protected place(c: Ctx): Rect {
    const b = talkBox(), rows = Math.max(1, ...this.scene.lines.map(l => this.rows(c, l).lines.length)), h = TOP + (rows - 1) * lineH(LINE_H) + FOOT;
    return { ...b, y: b.y + b.h - h, h };
  }
  /** A line in rows, all of them short of the "next" hint at the end of the last. */
  private rows(c: Ctx, line: string): { lines: string[]; size: number } {
    c.font = uiFont(TEXT_SIZE);
    return fitWrap(c, line, talkBox().w - SIDE * 2 - c.measureText(nextHint()).width - 10, TEXT_SIZE, MOST);
  }

  draw(c: Ctx): void {
    const coming = this.scene.opens === 'dark' ? 1 - ease(part(this.age, DARK)) : 0, going = this.darkens && this.phase === 'back' ? ease(part(this.t, BACK - 6)) : 0;
    if (coming > 0 || going > 0) {
      c.fillStyle = `rgba(12, 10, 24, ${Math.max(coming, going)})`;
      c.fillRect(0, 0, view.w, H);
    }
    if (this.frame <= 0) return;
    c.globalAlpha = this.frame;
    this.drawFrame(c, this.box(c));
    c.globalAlpha = 1;
  }
  protected drawFrame(c: Ctx, b: Rect): void { panel(c, 'panel_parchment', b); }

  drawText(c: Ctx): void {
    if (this.frame <= 0) return;
    c.globalAlpha = this.frame;
    this.drawLine(c, this.box(c));
    c.globalAlpha = 1;
  }

  /** The whole line at once, written as what a villager says is. */
  protected drawLine(c: Ctx, b: Rect): void {
    if (this.phase !== 'lines') return;
    label(c, nextHint(), b.x + b.w - SIDE, b.y + b.h - FOOT, { align: 'right', color: 'text_muted' });
    c.globalAlpha = Math.min(this.frame, part(this.t, LINE_IN));
    const { lines, size } = this.rows(c, this.line());
    lines.forEach((row, i) => label(c, row, b.x + SIDE, b.y + TOP + i * lineH(LINE_H), { size }));
    c.globalAlpha = this.frame;
  }
}

/** Somebody who speaks in a cutscene: the name over their line, whose voice it is (a row of assets/audio/voices.json) and their face for the talk box's portrait. `actor` is who of the World it is, if anybody. */
export interface Speaker extends Pick<MemoryScene, 'name' | 'speaker' | 'face'> { actor?: string }
/** One line of a scene in which people talk: somebody's, or the story's own. */
export interface Spoken { text: string; by: Speaker | null }
/**
 * A scene in which people talk among themselves (the supper in the square, features/supper/): its lines, the shot each is read over, and
 * the page that follows it, if any. It comes up from black and goes back to black. `after` is handed the scene's side of a cutscene, for a page that has a view of its own.
 */
export interface Film { lines: readonly Spoken[]; shots: readonly Shot[]; after?: (host: CutHost, over: () => void) => Overlay }

/** How fast somebody talks, in letters a step, and how long a finished line stays by itself, in steps. */
const TALK_SPEED = 0.7, TALK_REST = 200;

/** A cutscene in which people speak: a line of somebody's is a villager's talk in every way (the same box, their face and name, typed out in their own voice), and the story's own lines are as in any cutscene. */
export class SpokenOverlay extends CutsceneOverlay {
  private said = 0;
  private voices = new Map<string, Babbler>();

  /** `ended` is called as it closes. */
  constructor(host: CutHost, private spoken: readonly Spoken[], scene: Omit<CutScene, 'lines'>, private ended?: () => void) { super(host, { ...scene, lines: spoken.map(l => l.text) }); }

  private get by(): Speaker | null { return this.spoken[this.page]?.by ?? null; }
  /** The frame is up and a line is being said or read. */
  get saying(): boolean { return this.phase === 'lines'; }
  /** Somebody's line is being typed out now. */
  protected get talking(): boolean { return this.saying && this.by !== null && this.said < this.line().length; }

  private voice(who: string): Babbler {
    let v = this.voices.get(who);
    if (!v) { v = new Babbler(voiceFor(who)); this.voices.set(who, v); }
    return v;
  }

  protected override lineOver(press: boolean): boolean {
    const line = this.line(), before = this.said, by = this.by;
    if (!by) return super.lineOver(press);
    this.said = Math.min(line.length, this.said + TALK_SPEED);
    this.voice(by.speaker).step(line, Math.floor(before), Math.floor(this.said));
    if (this.said < line.length) { if (press) { this.said = line.length; this.t = 0; } return false; }
    if (before < line.length) this.t = 0;
    if (!press && this.t < TALK_REST) return false;
    // the last line stays written while the frame leaves
    if (this.page + 1 < this.scene.lines.length) this.said = 0;
    return true;
  }

  override update(ui: UiInput): 'close' | void {
    const over = super.update(ui), cut = this.host.cut;
    if (cut) cut.speaking = this.talking ? this.by?.actor : undefined;
    if (over) this.ended?.();
    return over;
  }

  protected override place(c: Ctx): Rect { return this.by ? talkBox() : super.place(c); }
  protected override drawFrame(c: Ctx, b: Rect): void { super.drawFrame(c, b); if (this.by) drawPortrait(c, b, this.by.face); }
  protected override drawLine(c: Ctx, b: Rect): void {
    if (this.by) drawSaid(c, b, { name: this.by.name, line: this.line(), shown: this.said });
    else super.drawLine(c, b);
  }
}

export class MemoryOverlay extends SpokenOverlay {
  constructor(host: CutHost, private who: MemoryScene, shots: readonly Shot[]) {
    super(host, who.lines.map(text => ({ text, by: who })), { shots, opens: 'away' });
  }

  override update(ui: UiInput): 'close' | void {
    const over = super.update(ui), cut = this.host.cut;
    if (cut) {
      const shown = this.phase === 'out' ? Math.max(0, this.t / OUT * 2 - 1) : this.phase === 'back' ? Math.max(0, 1 - this.t / 30) : 1;
      const talking = this.talking, was = cut.ghost;
      cut.ghost = { actor: this.who.actor, x: this.who.x, y: this.who.y, draw: this.who.draw, t: (was?.t ?? 0) + 1, shown, talking, been: was?.talking === talking ? was.been + 1 : 0 };
    }
    return over;
  }
}
