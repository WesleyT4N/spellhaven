// The look panel (dev build): a small bar over the game for comparing the stage's looks while playing. One button
// flips between the plain stage and the one with its effects (engine/stageLook.ts); the other opens a list where each
// effect, the hour and the place can be chosen. It is for choosing a look, and goes once one is chosen.
import { EFFECTS, isPlain, LIVING, PLAIN, type Effect, type Effects } from '../engine/stageLook';
import { hd } from '../scenes/hdView';
import { PlayScene } from '../scenes/play';
import { getScene } from '../scenes/scene';
import { dev } from './hook';
import { play } from './script';

const NAMES: Record<Effect, string> = { sun: 'Sun and shadows', relief: 'Raised stone', meadow: 'Grass', water: 'Water', air: 'Haze', rain: 'Rain' };
const CSS = `
#looks { position: fixed; top: 6px; left: 50%; transform: translateX(-50%); z-index: 5; font: 600 14px/1.2 system-ui, sans-serif; color: #2a2230; display: flex; flex-direction: column; align-items: center; gap: 6px; touch-action: manipulation; }
#looks .row { display: flex; gap: 6px; flex-wrap: wrap; justify-content: center; }
#looks button { font: inherit; color: inherit; min-height: 40px; padding: 0 14px; border: 2px solid #6a3b1f; border-radius: 8px; background: #f6e7c8; cursor: pointer; }
#looks button[aria-pressed="true"] { background: #a5582b; color: #fff6e6; }
#looks button:focus-visible { outline: 3px solid #ffe08a; outline-offset: 1px; }
#looks .list { background: rgba(26, 20, 32, 0.86); padding: 10px; border-radius: 12px; max-width: min(92vw, 460px); max-height: 72vh; overflow: auto; display: none; flex-direction: column; gap: 10px; }
#looks.open .list { display: flex; }
`;

export function installLookPanel(): void {
  const stage = hd.stage;
  if (!stage) return;
  const style = document.createElement('style'); style.textContent = CSS; document.head.append(style);
  const box = document.createElement('div'); box.id = 'looks';
  let chosen: Effects = stage.effects;
  const paint: Array<() => void> = [];
  const show = (e: Effects): void => { stage.effects = e; dev.redraw = true; for (const f of paint) f(); };
  const button = (text: string, press: () => void, pressed?: () => boolean): HTMLButtonElement => {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = text;
    // the game keeps the keyboard, and does not take the tap for a step or a spell
    b.addEventListener('pointerdown', ev => { ev.stopPropagation(); ev.preventDefault(); });
    b.addEventListener('click', () => { press(); document.getElementById('game')?.focus(); });
    if (pressed) paint.push(() => b.setAttribute('aria-pressed', String(pressed())));
    return b;
  };
  const row = (...of: HTMLElement[]): HTMLElement => { const r = document.createElement('div'); r.className = 'row'; r.append(...of); return r; };
  const flip = button('', () => { if (isPlain(stage.effects)) show(isPlain(chosen) ? LIVING : chosen); else { chosen = stage.effects; show(PLAIN); } });
  paint.push(() => { flip.textContent = isPlain(stage.effects) ? 'Showing: before' : 'Showing: after'; });
  const more = button('Options', () => { box.classList.toggle('open'); });
  const run = (script: string): void => { const s = getScene(); if (s instanceof PlayScene) play(s.world, script); dev.redraw = true; };
  const list = document.createElement('div'); list.className = 'list';
  list.append(
    row(...EFFECTS.map(k => button(NAMES[k], () => { chosen = { ...stage.effects, [k]: !stage.effects[k] }; show(chosen); }, () => stage.effects[k]))),
    row(...([['Dawn', '6:20'], ['Noon', '12:00'], ['Sunset', '18:40'], ['Night', '22:00']] as const).map(([n, t]) => button(n, () => run(`clock ${t}`)))),
    row(...([['Town', 'area town; tp 20 15'], ['Pond', 'area hill; tp 9 12'], ['Forest', 'area forest'], ['Beach', 'area beach; tp 22 20'], ['Tower', 'area tower']] as const).map(([n, t]) => button(n, () => run(t)))),
    row(button('Frame timer', () => { dev.timing = !dev.timing; for (const f of paint) f(); }, () => dev.timing)),
  );
  box.append(row(flip, more), list);
  document.body.append(box);
  // below the frame timer's two lines while it shows
  paint.push(() => { box.style.top = dev.timing ? '44px' : ''; });
  for (const f of paint) f();
}
