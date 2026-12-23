// The Spell reach part of the test ground's panel: a slider and a pair of buttons for each number of the picked spell's
// reach (reach.ts), big enough for a thumb, and the changes as text to copy out. On a phone it also picks the spell,
// since the list on the left is not shown there.
import { findSpell, isShapeId, SHAPES, SPELLS, spellFor, wordOf } from '../../game/data/spells';
import { must } from '../../must';
import { button, check, choice, h, row, targetOf } from './dom';
import type { SpellReach } from './reach';

export interface ReachHost {
  /** The picked spell's id. */
  readonly spell: string;
  /** Pick a spell; `cast` also casts it. */
  choose(spell: string, cast: boolean): void;
  /** Draw the panel again. */
  redraw(): void;
}

/** The spell to pick by its shape and its runes, and a button that casts it. */
export function spellPicker(host: ReachHost): Node[] {
  const spell = findSpell(host.spell);
  if (!spell) return [];
  const shape = spell.shape.kind, named = must(spellFor(spell.runes), 'the named spell');
  const pick = (runes: readonly string[], to: string): void => { if (isShapeId(to)) host.choose(must(spellFor(runes, to), 'a spell').id, false); };
  return [
    h('div', { class: 'row shapes' }, ...choice<string>(SHAPES.map(s => [s.id, s.name]), shape, to => pick(spell.runes, to))),
    h('div', { class: 'row' },
      h('select', { 'aria-label': 'Runes', onchange: e => { const id = targetOf(e, HTMLSelectElement).value; pick(must(findSpell(id), 'a named spell').runes, shape); } },
        ...SPELLS.map(s => h('option', { value: s.id, selected: s.id === named.id }, `${wordOf(s.id)} (${s.runes.join(' + ')})`))),
      button('Cast', () => host.choose(host.spell, true))),
  ];
}

export function reachForm(reach: SpellReach, host: ReachHost): Node[] {
  const spell = findSpell(host.spell);
  if (!spell) return [];
  const shape = SHAPES.find(s => s.id === spell.shape.kind)?.name ?? '', others = reach.sharing(spell.id).filter(n => n !== spell.name);
  const out = h('textarea', { readonly: true, 'aria-label': 'Changes' });
  const changed = (): void => { out.value = reach.text(); out.hidden = !out.value; };
  const knobs = reach.knobs(spell.id).map(k => {
    const value = h('b', {}), slider = h('input', { type: 'range', min: k.min, max: k.max, step: k.step, value: k.value, 'aria-label': k.name });
    const show = (v: number): void => { value.textContent = v === k.was ? `${v}` : `${v} (was ${k.was})`; value.classList.toggle('mod', v !== k.was); };
    const set = (v: number): void => {
      reach.set(spell.id, k.field, v);
      const now = reach.knobs(spell.id).find(o => o.field === k.field)?.value ?? v;
      slider.value = String(now);
      show(now);
      changed();
    };
    slider.addEventListener('input', () => set(Number(slider.value)));
    show(k.value);
    return h('div', { class: 'knob' }, h('div', {}, `${k.name} `, value),
      h('div', { class: 'row' }, button('−', () => set(Number(slider.value) - k.step), { title: `Less ${k.name.toLowerCase()}` }), slider, button('+', () => set(Number(slider.value) + k.step), { title: `More ${k.name.toLowerCase()}` })));
  });
  changed();
  return [
    ...knobs,
    row('Change', check(`every ${shape} together`, reach.every, on => { reach.every = on; host.redraw(); })),
    !reach.every && others.length > 0 && h('div', { class: 'muted' }, `Also changes ${others.join(', ')}`),
    h('div', { class: 'row' },
      button('Copy changes', () => { out.focus(); out.select(); void navigator.clipboard?.writeText(out.value).catch(() => {}); }),
      button('Put back', () => { reach.undo(); host.redraw(); })),
    out,
  ].filter((k): k is HTMLDivElement | HTMLTextAreaElement => k !== false);
}
