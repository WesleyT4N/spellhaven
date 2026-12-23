// The part of the film script that runs inside the game's page (scripts/explain.ts bundles it in): it plays a
// section's scenes frame by frame on the dev hook's stopped clock and hands each frame back as a JPEG.
import digits from '../../assets/ui/fonts/Silkscreen-Regular.ttf';
import { must } from '../../src/must';
import type { Section, VoiceLine } from './section';
import { FPS, H, Shot, W, type SoundCue } from './shot';
import { SECTIONS } from './sections';

// the UI font's 5 reads as an S, which will not do for real numbers: the figures alone come from the keycaps' font
const DIGITS = new FontFace('Digits', `url(${digits})`, { unicodeRange: 'U+30-39' });

const nextFrame = (): Promise<void> => new Promise(r => requestAnimationFrame(() => r()));

class Filming {
  private readonly canvas = Object.assign(document.createElement('canvas'), { width: W, height: H });
  private shot: Shot | null = null;
  private section: Section | null = null;
  private scene = 0;

  /** Open a scene. Returns how many frames it takes. */
  async open(id: string, scene: number, line: VoiceLine, only: number[] | null, screens: Readonly<Record<string, string>>): Promise<number> {
    document.fonts.add(await DIGITS.load());
    this.section = must(SECTIONS.find(s => s.id === id), `the section ${id}`);
    this.scene = scene;
    const sc = must(this.section.scenes[scene], `scene ${scene}`), secs = line.secs + (sc.tail ?? 0.45);
    const shot = this.shot = new Shot(must(this.canvas.getContext('2d'), 'a 2D canvas'), window.spellhaven, secs, line.words, only);
    for (const [name, url] of Object.entries(screens)) { const img = new Image(); img.src = url; await img.decode(); shot.screens.set(name, img); }
    shot.stand(sc.setup);
    await this.drawn();
    await sc.prepare?.(shot);
    return Math.round(secs * FPS);
  }
  /** Wait for the game to have drawn itself. This callback runs after the game's own in the same frame, while the 3D canvas still holds its picture. */
  private async drawn(): Promise<void> { window.spellhaven.redraw(); await nextFrame(); }

  /** Play on to a frame of the scene and hand it back. The frames on the way there move the game but are not drawn. */
  async frame(n: number): Promise<string> {
    const s = must(this.shot, 'an open scene'), sc = must(this.section?.scenes[this.scene], 'an open scene');
    for (; s.frame <= n; s.frame++) { s.t = s.frame / FPS; sc.play(s); }
    s.frame = n;
    await this.drawn();
    s.c.setTransform(1, 0, 0, 1, 0, 0); s.c.globalAlpha = 1;
    sc.draw(s);
    s.frame = n + 1;
    const jpeg = this.canvas.toDataURL('image/jpeg', 0.93);
    return jpeg.slice(jpeg.indexOf(',') + 1);
  }
  sounds(): SoundCue[] { return this.shot?.sounds ?? []; }
}

declare global { interface Window { filming: Filming } }
window.filming = new Filming();
