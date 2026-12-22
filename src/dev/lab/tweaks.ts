// The JSON files the lab edits. A tweak changes the very object the game reads (engine/assets.ts hands both the same
// one), so it shows at once here and in play; beside each file edited is a copy of it as it was, to say what has changed
// and to put it back. Writing a file is the dev server's work (scripts/labSave.ts).
import { assetData, inkImages } from '../../engine/assets';
import type { InkRule } from '../../engine/ink';
import { EFFECTS, isEffectName } from '../../game/fx';
import { isRecord } from '../../guards';
import { changes, getAt, restore, setAt, type Catalogue, type Json, type Path } from './catalogue';

/** The ink outline's rule: a change to it re-inks every picture. */
export const INK_JSON = 'ink.json';
/** A JSON file being edited: the object the game reads, and a copy of it as it was when the lab first opened it. */
interface Doc { data: Json; original: Json }

export class Tweaks {
  private docs = new Map<string, Doc>();
  constructor(private catalogue: Catalogue) {}

  /** A file under assets/, or null if there is none. */
  doc(json: string): Readonly<Doc> | null { return this.open(json); }
  private open(json: string): Doc | null {
    let d = this.docs.get(json);
    if (!d) {
      const data = assetData<Json>(json);
      if (data === undefined) return null;
      d = { data, original: structuredClone(data) };
      this.docs.set(json, d);
    }
    return d;
  }

  /** Change one value of a file. `path` is dotted, as in "effects.fireball-shot.fps". */
  set(json: string, path: string, value: number | boolean | string): void {
    const d = this.open(json);
    if (!d) throw new Error(`no JSON asset ${json}`);
    const p = path.split('.').map(k => (/^\d+$/.test(k) ? Number(k) : k));
    if (typeof getAt(d.data, p) !== typeof value) throw new Error(`${json} has no ${typeof value} at ${path}`);
    this.write(json, p, value);
    if (json === INK_JSON) inkImages(assetData<InkRule>(INK_JSON)); // the same object as d.data; the outlines were made with the old rule: start them again
  }
  /** Write a value where one is known to be. */
  write(json: string, path: Path, value: number | boolean | string): void {
    const d = this.open(json);
    if (!d) return;
    setAt(d.data, path, value);
    this.edited(json);
  }
  /** Put a file back as it was. */
  undo(json: string): void {
    const d = this.open(json);
    if (!d) return;
    restore(d.data, d.original);
    this.edited(json);
  }

  /** After an edit: keep game/fx.ts's table in step, should it ever hold copies and not the same objects. */
  private edited(json: string): void {
    const d = this.docs.get(json);
    for (const e of this.catalogue.effects) {
      if (e.json !== json || !isEffectName(e.name) || !d) continue;
      const def = getAt(d.data, e.table ? [e.table, e.name] : [e.name]), live: unknown = EFFECTS[e.name];
      if (def && def !== live) Object.assign(EFFECTS[e.name], def);
    }
  }

  /** What has changed in one file since it was opened or saved. */
  changed(json: string): string[] {
    const d = this.docs.get(json);
    return d ? changes(d.data, d.original) : [];
  }
  /** The files with unsaved tweaks, and what changed in each. */
  dirty(): Record<string, string[]> {
    const out: Record<string, string[]> = {};
    for (const json of this.docs.keys()) { const ch = this.changed(json); if (ch.length) out[json] = ch; }
    return out;
  }

  /** Write a file back through the dev server. Says how it went, for the panel. */
  async save(json: string): Promise<{ saved: boolean; status: string }> {
    const d = this.open(json);
    if (!d) return { saved: false, status: '' };
    try {
      const r = await fetch('/__lab/save', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: json, data: d.data }) });
      const j: unknown = await r.json();
      if (!isRecord(j) || !j.ok) throw new Error(isRecord(j) && typeof j.error === 'string' ? j.error : undefined);
      d.original = structuredClone(d.data);
      return { saved: true, status: `Saved ${typeof j.path === 'string' ? j.path : ''}` };
    } catch (e) {
      return { saved: false, status: `Not saved: ${e instanceof Error ? e.message : String(e)}` };
    }
  }
}
