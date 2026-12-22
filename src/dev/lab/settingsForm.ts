// The Settings part of the lab's right panel: an input for every number, switch and text of the picked entry, and the
// buttons that keep the tweaks. It shows whatever fields an entry has, so a new field needs nothing here.
import { fields, getAt, type Path } from './catalogue';
import { button, h, row, targetOf } from './dom';
import type { Tweaks } from './tweaks';

/** The parts of a JSON file that are the picked entry's. */
export interface Entry { json: string; roots: Path[] }
/** What the form needs of the lab around it. */
export interface FormHost {
  /** How the last save went, shown under the form until the next tweak. */
  status: string;
  /** Whether the dev server is there to write files (null until it has answered). */
  readonly canSave: boolean | null;
  save(json: string): Promise<boolean>;
  /** Draw the panel again. */
  redraw(): void;
}

/** A button that writes a file, off where there is no server to do it. */
export const saveButton = (host: FormHost, text: string, json: string): HTMLButtonElement =>
  button(text, () => void host.save(json), { disabled: !host.canSave, title: host.canSave ? `Rewrites assets/${json}` : 'Needs the dev server (npm run dev)' });

export function settingsForm(tweaks: Tweaks, { json, roots }: Entry, host: FormHost): Node[] {
  const d = tweaks.doc(json);
  if (!d) return [];
  const state = h('div', { class: 'muted' });
  const refresh = (): void => {
    const n = tweaks.changed(json).length;
    state.textContent = host.status || (n ? `${n} unsaved ${n === 1 ? 'change' : 'changes'} in ${json}` : `${json}: no changes`);
  };
  const rows: Node[] = [];
  for (const root of roots) {
    const at = getAt(d.data, root);
    if (at === undefined) continue;
    for (const f of fields(at, root)) {
      const inList = typeof f.path[f.path.length - 1] === 'number';
      if (inList && typeof f.value === 'string') continue; // lists of names (the direction order) are not tweaks
      const was = getAt(d.original, f.path);
      const name = f.path.slice(root.length > 1 ? root.length : 0).join('.') || String(root[root.length - 1]);
      const apply = (el: HTMLInputElement, v: number | boolean | string): void => {
        tweaks.write(json, f.path, v);
        el.classList.toggle('mod', v !== was);
        host.status = '';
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
      saveButton(host, 'Save to file', json),
      button('Copy JSON', () => {
        text.value = JSON.stringify(d.data, null, 2);
        text.hidden = false;
        void navigator.clipboard?.writeText(text.value).catch(() => {});
      }, { title: `The whole of assets/${json} with the tweaks` }),
      button('Undo tweaks', () => { tweaks.undo(json); host.status = ''; host.redraw(); })),
    state,
    text,
  ];
}
