// A tiny DOM toolkit for the asset lab's side panels: plain elements in the game's wood and parchment colours.
// The game itself draws everything on the canvas; only dev tools use the DOM.

const CSS = `
.lab { position: fixed; top: 0; bottom: 0; z-index: 20; overflow-y: auto; padding: 10px; box-sizing: border-box;
  font: 12px/1.4 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; color: #fff6e6; background: #2a2230f2; border: 0 solid #6a3d1f; }
.lab * { box-sizing: border-box; }
.lab.left { left: 0; width: 220px; border-right-width: 2px; }
.lab.right { right: 0; width: 320px; border-left-width: 2px; }
.lab h2 { font-size: 12px; margin: 14px 0 6px; color: #ffe37a; letter-spacing: .06em; text-transform: uppercase; }
.lab h2:first-child { margin-top: 0; }
.lab button, .lab select, .lab input, .lab textarea { font: inherit; color: #fff6e6; background: #1a141f; border: 1px solid #a8642f; padding: 2px 6px; border-radius: 2px; }
.lab button { cursor: pointer; }
.lab button:hover { border-color: #ffe37a; }
.lab button.on { background: #6a3d1f; border-color: #ffe37a; color: #ffe37a; }
.lab button:disabled { opacity: .4; cursor: default; }
.lab input[type=number] { width: 68px; }
.lab input[type=text] { width: 100%; }
.lab input.mod { border-color: #ffe37a; color: #ffe37a; }
.lab textarea { width: 100%; height: 120px; margin-top: 6px; white-space: pre; }
.lab .row { display: flex; flex-wrap: wrap; gap: 4px; align-items: center; margin: 4px 0; }
.lab .row > span:first-child { min-width: 86px; color: #f3cfa0; }
.lab .muted { color: #b9a3a8; }
.lab .bad { color: #ff8a7a; }
.lab .good { color: #a6e08a; }
.lab label { display: inline-flex; gap: 4px; align-items: center; cursor: pointer; }
.lab .list button { display: block; width: 100%; text-align: left; border-color: transparent; background: none; padding: 1px 6px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.lab .list button:hover { border-color: #a8642f; }
.lab .list button.on { background: #6a3d1f; border-color: #ffe37a; }
.lab .list button.group { color: #ffe37a; margin-top: 8px; text-transform: uppercase; letter-spacing: .06em; }
.lab b { font-weight: normal; }
.lab b.mod { color: #ffe37a; }
.lab [hidden], .lab[hidden], .lab-open[hidden] { display: none; }
.lab .knob { margin: 8px 0; }
.lab .knob .row { flex-wrap: nowrap; }
.lab .knob button { width: 40px; height: 36px; font-size: 18px; flex: none; }
.lab .knob input { flex: 1; min-width: 0; height: 36px; accent-color: #ffe37a; }
.lab.small { font-size: 14px; touch-action: pan-y; }
.lab.small h2 { font-size: 13px; }
.lab.small button, .lab.small select, .lab.small label { min-height: 40px; }
.lab.small button, .lab.small select { padding: 4px 10px; }
.lab.small select { flex: 1; min-width: 0; }
.lab.small .shapes button { flex: 1; padding: 4px 2px; }
.lab.small input[type=checkbox] { width: 22px; height: 22px; }
.lab.small .knob button { width: 44px; height: 44px; }
.lab-open { position: fixed; z-index: 20; right: 0; top: 38%; padding: 12px 10px; font: 14px ui-monospace, Menlo, Consolas, monospace; color: #ffe37a; background: #2a2230f2; border: 2px solid #a8642f; border-right: 0; border-radius: 6px 0 0 6px; }
`;

let styled = false;

type Attrs = Record<string, string | number | boolean | ((e: Event) => void) | undefined>;
type Child = Node | string | number | null | undefined | false;

/** Create an element: h('div', { class: 'row', onclick: fn }, 'text', child). */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...kids: Child[]): HTMLElementTagNameMap[K] {
  if (!styled) {
    styled = true;
    const s = document.createElement('style');
    s.textContent = CSS;
    document.head.appendChild(s);
  }
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === false) continue;
    if (typeof v === 'function') el.addEventListener(k.replace(/^on/, ''), v);
    else if (k === 'class') el.className = String(v);
    else if (k === 'value' && (el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement)) el.value = String(v);
    else if (k === 'checked' && el instanceof HTMLInputElement) el.checked = !!v;
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of kids) if (c !== null && c !== undefined && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}

export const button = (text: string, onclick: () => void, o: { on?: boolean; title?: string; disabled?: boolean } = {}): HTMLButtonElement =>
  h('button', { onclick, class: o.on ? 'on' : '', title: o.title, disabled: o.disabled }, text);

/** A labelled row. */
export const row = (name: string, ...kids: Child[]): HTMLDivElement => h('div', { class: 'row' }, h('span', {}, name), ...kids);

/** One button per option, the current one lit. */
export function choice<T extends string | number | boolean>(options: Array<[T, string]>, current: T, pick: (v: T) => void): HTMLElement[] {
  return options.map(([v, text]) => button(text, () => pick(v), { on: v === current }));
}

/** The element an event came from, which must be of this kind (the lab's handlers sit on its inputs and selects). */
export function targetOf<T extends Element>(e: Event, kind: { new (): T }): T {
  if (!(e.target instanceof kind)) throw new Error(`expected an event from a ${kind.name}`);
  return e.target;
}

export const check = (text: string, on: boolean, set: (on: boolean) => void): HTMLLabelElement =>
  h('label', {}, h('input', { type: 'checkbox', checked: on, onchange: e => set(e.target instanceof HTMLInputElement && e.target.checked) }), text);
