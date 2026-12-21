// The full 3D look's buttons (dev build, while it is an experiment): a switch between today's look and
// full 3D. It is a page element over the game, at the top. Shown when the
// build asks for the look (PREVIEW_ROAM=1), or the link says `#full3d`.
import { hasPack, wear } from '../engine/assets';
import { readText, writeText } from '../engine/storage';
import { roaming, setRoaming } from '../scenes/roam';

declare const __ROAM__: boolean | undefined;
const KEY = 'spellhaven.roam';
/** The packs full 3D is made of: the characters and the world's things as models. */
const MODELS = ['smooth', 'world'];
/** The character styles being tried (art-src/forge/styles/): a pack worn over the first set, which has whoever it leaves out. */
const STYLES = [['Simple anime', 'simple'], ['Dot eyes', 'dots'], ['Tiny', 'tiny'], ['Anime', 'anime'], ['Storybook', 'story'], ['Tall', 'lean'], ['Peg dolls', 'pegs'], ['Animals', 'beasts'], ['First set', null]] as const;
const STYLE_KEY = 'spellhaven.cast2';
let style: string | null = null;

/** Turn full 3D on or off, with the models it needs. False if this device cannot show it. */
export async function roam(on: boolean): Promise<boolean> {
  await wear(on ? [...(style ? [style] : []), ...MODELS] : []);
  const ok = setRoaming(on);
  if (!ok) await wear([]);
  return ok;
}

/** Dress the characters in one of the styles, or with null in the first set. */
export async function setStyle(name: string | null): Promise<void> { style = name && hasPack(name) ? name : null; if (roaming()) await roam(true); }

const CSS = `
#roam { position: fixed; top: max(6px, env(safe-area-inset-top)); left: 50%; transform: translateX(-50%); z-index: 5; font: 600 14px/1 system-ui, sans-serif; color: #4a3524; display: flex; gap: 6px; touch-action: manipulation; }
#roam > * { background: #f4e6c4; border: 3px solid #a8713a; border-radius: 12px; box-shadow: 0 2px 0 #5d3a1c; }
#roam .of { display: flex; padding: 2px; }
#roam .of[hidden] { display: none; }
#roam .name { min-width: 76px; text-align: center; align-self: center; }
#roam button { font: inherit; color: inherit; border: 0; background: none; padding: 0 11px; min-height: 34px; border-radius: 8px; cursor: pointer; white-space: nowrap; }
#roam .of button[aria-pressed=true] { background: #8a5a2e; color: #fff4d8; }
#roam[aria-busy=true] { opacity: 0.6; }
#roam :focus-visible { outline: 3px solid #3f7fd0; outline-offset: 1px; }`;

export async function installRoam(): Promise<void> {
  const built = typeof __ROAM__ !== 'undefined' && __ROAM__;
  if (!built && location.hash !== '#full3d') return;
  const last = readText(STYLE_KEY);
  style = last === null ? 'simple' : STYLES.find(([, pack]) => pack === last)?.[1] ?? null;
  let on = await roam(readText(KEY) !== 'flat');
  const box = Object.assign(document.createElement('div'), { id: 'roam' }), css = Object.assign(document.createElement('style'), { textContent: CSS });
  const of = Object.assign(document.createElement('div'), { className: 'of' });
  of.setAttribute('role', 'group'); of.setAttribute('aria-label', 'Look');
  const picks = ([['Today', false], ['Full 3D', true]] as const).map(([name, want]) => {
    const b = Object.assign(document.createElement('button'), { textContent: name });
    b.onclick = () => { box.setAttribute('aria-busy', 'true'); void roam(want).then(ok => { if (ok) { on = want; writeText(KEY, want ? 'full' : 'flat'); } box.removeAttribute('aria-busy'); show(); }); };
    of.append(b);
    return { b, want };
  });
  // the character styles, one after the other: an arrow each way round, and the name of the one on show
  const cast = Object.assign(document.createElement('div'), { className: 'of' }), name = Object.assign(document.createElement('span'), { className: 'name' });
  cast.setAttribute('role', 'group'); cast.setAttribute('aria-label', 'Characters'); name.setAttribute('aria-live', 'polite');
  const at = (): number => Math.max(0, STYLES.findIndex(([, pack]) => pack === style));
  const arrow = (way: number, sign: string, label: string): HTMLButtonElement => {
    const b = Object.assign(document.createElement('button'), { textContent: sign });
    b.setAttribute('aria-label', label);
    b.onclick = () => {
      const pack = STYLES[(at() + way + STYLES.length) % STYLES.length]?.[1] ?? null;
      box.setAttribute('aria-busy', 'true');
      void setStyle(pack).then(() => { writeText(STYLE_KEY, pack ?? ''); box.removeAttribute('aria-busy'); show(); });
    };
    return b;
  };
  cast.append(arrow(-1, '\u25c0', 'Characters before'), name, arrow(1, '\u25b6', 'Next characters'));
  const show = (): void => {
    for (const p of picks) p.b.setAttribute('aria-pressed', String(p.want === on));
    name.textContent = STYLES[at()]?.[0] ?? '';
    cast.hidden = !on;
  };
  // the game listens to the whole page: what is pressed here is not for it
  for (const type of ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'keydown']) box.addEventListener(type, e => e.stopPropagation());
  box.append(of, cast); document.body.append(css, box);
  box.addEventListener('click', () => document.getElementById('game')?.focus());
  show();
}
