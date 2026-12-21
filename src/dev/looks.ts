// The looks panel (dev build): change what the characters, the world and the sound are made of while the game runs, to
// compare the assets under assets/ with the packs under packs/ (engine/assets.ts, `wear`). A brush button at the top of
// the page opens it. It is a page element over the game, not a menu in it, so it can stay open while playing.
// Shown when the build names the looks it opens in (PREVIEW_LOOKS), or the link says `#looks`.
import { hasPack, wear } from '../engine/assets';
import { renewAudio } from '../engine/audio';
import { readText, writeText } from '../engine/storage';

declare const __LOOKS__: string | null | undefined;
/** Each row of the panel: its name, and what it can be, each a pack (null for the game's own assets). */
const ROWS = [
  { id: 'cast', name: 'Characters', of: [['Today', null], ['Pixel', 'pixel'], ['3D', 'smooth'], ['Blocks', 'blocks']] },
  { id: 'world', name: 'World', of: [['Today', null], ['New', 'world']] },
  { id: 'sound', name: 'Sound', of: [['Today', null], ['New', 'sound']] },
] as const;
const KEY = 'spellhaven.looks';
const picks = new Map<string, string | null>(ROWS.map(r => [r.id, null]));
let sound: string | null = null;

/** The packs picked now, in the panel's order. */
export const looks = (): string[] => [...picks.values()].filter((p): p is string => p !== null);

/** Wear these packs (`smooth world sound`, in any order; anything not named is today's). */
export async function setLooks(names: string): Promise<void> {
  const want = names.split(/[\s,]+/);
  for (const r of ROWS) picks.set(r.id, r.of.find(([, pack]) => pack !== null && want.includes(pack) && hasPack(pack))?.[1] ?? null);
  await wear(looks());
  const now = picks.get('sound') ?? null;
  if (now !== sound) { sound = now; renewAudio(); }
}

const CSS = `
#looks { position: fixed; top: max(6px, env(safe-area-inset-top)); left: 50%; transform: translateX(-50%); z-index: 5; font: 600 14px/1 system-ui, sans-serif; color: #4a3524; display: flex; flex-direction: column; align-items: center; gap: 6px; touch-action: manipulation; }
#looks button { font: inherit; color: inherit; border: 0; background: none; padding: 0 12px; min-height: 38px; border-radius: 8px; cursor: pointer; }
#looks .brush { background: #f4e6c4; border: 3px solid #a8713a; display: flex; align-items: center; gap: 6px; box-shadow: 0 2px 0 #5d3a1c; }
#looks .rows { background: #f4e6c4; border: 3px solid #a8713a; border-radius: 12px; padding: 8px 10px; display: grid; grid-template-columns: auto auto; gap: 6px 10px; align-items: center; box-shadow: 0 3px 0 #5d3a1c; }
#looks .rows[hidden] { display: none; }
#looks .of { display: flex; background: #e2cb9b; border-radius: 10px; padding: 2px; }
#looks .of button[aria-pressed=true] { background: #8a5a2e; color: #fff4d8; }
#looks[aria-busy=true] .rows { opacity: 0.6; }
#looks :focus-visible { outline: 3px solid #3f7fd0; outline-offset: 1px; }`;
const BRUSH = '<svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true"><path d="M20 2 9.500 11.500l2 2z" fill="#a8713a"/><path d="M8.500 12.500c-3 0-4 2-4 4 0 1.500-1.500 2.500-2.500 2.500 3 1.500 9 1 9-3.500z" fill="#3f63c8"/></svg>';

/** Put the panel on the page, and wear what the build or the last visit asks for. */
export async function installLooks(): Promise<void> {
  const built = typeof __LOOKS__ === 'undefined' ? null : __LOOKS__, shown = built !== null || location.hash === '#looks';
  if (!shown) return;
  await setLooks(readText(KEY) ?? built ?? '');
  const box = Object.assign(document.createElement('div'), { id: 'looks' }), style = Object.assign(document.createElement('style'), { textContent: CSS });
  const brush = Object.assign(document.createElement('button'), { className: 'brush', innerHTML: `${BRUSH}<span>Looks</span>`, title: 'Looks' }), rows = Object.assign(document.createElement('div'), { className: 'rows' });
  brush.setAttribute('aria-label', 'Change how the game looks and sounds');
  // on a phone it starts shut: open, it would cover the mage
  rows.hidden = innerHeight < 560 || innerWidth < 560;
  brush.setAttribute('aria-expanded', String(!rows.hidden));
  const buttons: Array<() => void> = [], show = (): void => { for (const b of buttons) b(); };
  brush.onclick = () => { rows.hidden = !rows.hidden; brush.setAttribute('aria-expanded', String(!rows.hidden)); };
  for (const r of ROWS) {
    const of = Object.assign(document.createElement('div'), { className: 'of' });
    of.setAttribute('role', 'group'); of.setAttribute('aria-label', r.name);
    for (const [name, pack] of r.of) {
      if (pack !== null && !hasPack(pack)) continue;
      const b = Object.assign(document.createElement('button'), { textContent: name });
      b.onclick = () => {
        const next = [...picks].map(([id, p]) => id === r.id ? pack : p).filter(p => p !== null).join(' ');
        box.setAttribute('aria-busy', 'true');
        void setLooks(next).then(() => { writeText(KEY, next); box.removeAttribute('aria-busy'); show(); });
      };
      buttons.push(() => b.setAttribute('aria-pressed', String((picks.get(r.id) ?? null) === pack)));
      of.append(b);
    }
    rows.append(Object.assign(document.createElement('span'), { textContent: r.name }), of);
  }
  // the game listens to the whole page: what is pressed here is not for it
  for (const type of ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'keydown']) box.addEventListener(type, e => e.stopPropagation());
  box.append(brush, rows); document.body.append(style, box);
  // keep the keyboard on the game
  box.addEventListener('click', () => document.getElementById('game')?.focus());
  show();
}
