// The full 3D look's buttons (dev build, while it is an experiment): a switch between today's look and full 3D, and
// for full 3D a button that goes round the camera's views. They are page elements over the game, at the top. Shown when the
// build asks for the look (PREVIEW_ROAM=1), or the link says `#full3d`.
import { wear } from '../engine/assets';
import { readText, writeText } from '../engine/storage';
import { setRoaming, setView3d, turnCamera, viewNow, VIEWS } from '../scenes/roam';

declare const __ROAM__: boolean | undefined;
const KEY = 'spellhaven.roam';
/** The packs full 3D is made of: the characters and the world's things as models. */
const MODELS = ['smooth', 'world'];

/** Turn full 3D on or off, with the models it needs. False if this device cannot show it. */
export async function roam(on: boolean): Promise<boolean> {
  await wear(on ? MODELS : []);
  const ok = setRoaming(on);
  if (!ok) await wear([]);
  return ok;
}

const CSS = `
#roam { position: fixed; top: max(6px, env(safe-area-inset-top)); left: 50%; transform: translateX(-50%); z-index: 5; font: 600 14px/1 system-ui, sans-serif; color: #4a3524; display: flex; gap: 6px; touch-action: manipulation; }
#roam > * { background: #f4e6c4; border: 3px solid #a8713a; border-radius: 12px; box-shadow: 0 2px 0 #5d3a1c; }
#roam .of { display: flex; padding: 2px; }
#roam button { font: inherit; color: inherit; border: 0; background: none; padding: 0 11px; min-height: 34px; border-radius: 8px; cursor: pointer; white-space: nowrap; }
#roam .of button[aria-pressed=true] { background: #8a5a2e; color: #fff4d8; }
#roam > button { border: 3px solid #a8713a; background: #f4e6c4; min-height: 44px; min-width: 48px; display: grid; place-items: center; border-radius: 12px; }
#roam[aria-busy=true] { opacity: 0.6; }
#roam :focus-visible { outline: 3px solid #3f7fd0; outline-offset: 1px; }
#roam [hidden] { display: none; }`;
const CAMERA = '<svg width="24" height="20" viewBox="0 0 24 20" aria-hidden="true"><path d="M8 3l2-2h5l2 2h4a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" fill="#8a5a2e"/><circle cx="12.500" cy="10" r="4.200" fill="#f4e6c4"/><circle cx="12.500" cy="10" r="2" fill="#3f63c8"/></svg>';

export async function installRoam(): Promise<void> {
  const built = typeof __ROAM__ !== 'undefined' && __ROAM__;
  if (!built && location.hash !== '#full3d') return;
  let on = await roam(readText(KEY) !== 'flat');
  const box = Object.assign(document.createElement('div'), { id: 'roam' }), style = Object.assign(document.createElement('style'), { textContent: CSS });
  const of = Object.assign(document.createElement('div'), { className: 'of' }), camera = Object.assign(document.createElement('button'), { innerHTML: CAMERA, title: 'Change the view' });
  of.setAttribute('role', 'group'); of.setAttribute('aria-label', 'Look'); camera.setAttribute('aria-label', 'Change the camera view');
  const picks = ([['Today', false], ['Full 3D', true]] as const).map(([name, want]) => {
    const b = Object.assign(document.createElement('button'), { textContent: name });
    b.onclick = () => { box.setAttribute('aria-busy', 'true'); void roam(want).then(ok => { if (ok) { on = want; writeText(KEY, want ? 'full' : 'flat'); } box.removeAttribute('aria-busy'); show(); }); };
    of.append(b);
    return { b, want };
  });
  const show = (): void => { for (const p of picks) p.b.setAttribute('aria-pressed', String(p.want === on)); camera.hidden = !on; };
  camera.onclick = () => { setView3d(VIEWS[(VIEWS.findIndex(v => v.id === viewNow()) + 1) % VIEWS.length]?.id ?? 'open'); turnCamera(0); };
  // the game listens to the whole page: what is pressed here is not for it
  for (const type of ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'keydown']) box.addEventListener(type, e => e.stopPropagation());
  box.append(of, camera); document.body.append(style, box);
  box.addEventListener('click', () => document.getElementById('game')?.focus());
  show();
}
