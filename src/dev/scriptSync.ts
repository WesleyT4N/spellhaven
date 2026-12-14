// Carrying the script between script/script.json and the script editor page (script/editor/index.html).
// The editor keeps one document for each entry, at `script/<entry id>`:
//   lines   what the editor shows and anyone may change there
//   game    what script/script.json held the last time the script was pushed
//   order, section, group, label, who, note, max, min, most, tokens   the entry's row of the catalogue
// An entry whose `lines` differ from its `game` has been edited on the page and is not in the game yet.
// Everything here is pure: scripts/scriptsync.ts reads and writes the files, and docs/SCRIPT.md has the routine.
import { checkScript, scriptCatalogue, type ScriptEntry } from './scriptCatalogue';

export type Script = Record<string, string[]>;

/** One entry's document in the editor. */
export interface EditorDoc extends Omit<ScriptEntry, 'id' | 'who'> {
  order: number;
  who: string;
  lines: string[];
  game: string[];
}

/** What the editor holds for one entry, as a listing of its documents gives it. */
export interface Held { data: Partial<EditorDoc> & Record<string, unknown>; version: number }

/** One write to the editor: a whole document, some fields of one, or its removal. */
export interface Write { op: 'set' | 'merge' | 'delete'; id: string; data?: Partial<EditorDoc>; ifVersion?: number }

const same = (a: readonly unknown[] | undefined, b: readonly unknown[] | undefined): boolean =>
  !!a && !!b && a.length === b.length && a.every((x, i) => x === b[i]);
const strings = (v: unknown): string[] | undefined => (Array.isArray(v) && v.every(x => typeof x === 'string') ? (v as string[]) : undefined);

/** The catalogue's row for each entry, as the editor keeps it. */
function rows(): Map<string, Omit<EditorDoc, 'lines' | 'game'>> {
  const out = new Map<string, Omit<EditorDoc, 'lines' | 'game'>>();
  scriptCatalogue().forEach((e, order) => {
    const { id, who, ...rest } = e;
    out.set(id, { order, ...rest, who: who ?? '' });
  });
  return out;
}

/** Every entry's document for an empty editor: the page shows exactly the file. */
export function editorDocs(script: Script): Array<{ id: string; data: EditorDoc }> {
  return [...rows()].map(([id, row]) => ({ id, data: { ...row, lines: [...(script[id] ?? [])], game: [...(script[id] ?? [])] } }));
}

/** The lines somebody changed on the page and the game does not have yet. */
export function editedOnPage(held: Record<string, Held>): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const [id, h] of Object.entries(held)) {
    const lines = strings(h.data.lines), game = strings(h.data.game);
    if (lines && !same(lines, game)) out[id] = lines;
  }
  return out;
}

export interface Pull {
  /** The script file after the pull. */
  script: Script;
  /** Entries whose lines came from the page. */
  taken: string[];
  /** Entries edited on the page that stay as they are in the file, each with why. */
  held: Array<{ id: string; why: string }>;
}

/**
 * Take the page's edits into the script file. An edit is left on the page, and said so, when the file's own lines
 * changed since the last push (somebody has to choose), when the game has no such entry, or when the lines would
 * not fit where the game draws them.
 */
export function pull(script: Script, held: Record<string, Held>): Pull {
  const out: Pull = { script: Object.fromEntries(Object.entries(script).map(([id, lines]) => [id, [...lines]])), taken: [], held: [] };
  const known = rows();
  for (const [id, lines] of Object.entries(editedOnPage(held))) {
    const file = script[id], game = strings(held[id].data.game);
    if (!known.has(id) || !file) { out.held.push({ id, why: 'the game has no such entry' }); continue; }
    if (same(file, lines)) continue;
    if (game && !same(file, game)) { out.held.push({ id, why: 'the file changed too since the last push: choose one by hand' }); continue; }
    const before = new Set(checkScript(out.script));
    const problems = checkScript({ ...out.script, [id]: lines }).filter(p => !before.has(p));
    if (problems.length) { out.held.push({ id, why: problems.join(' ') }); continue; }
    out.script[id] = [...lines];
    out.taken.push(id);
  }
  return out;
}

/**
 * The writes that bring the editor up to date with the script file. An entry the page has an edit for keeps that
 * edit (only its `game` and its catalogue row move); every other entry shows the file's lines. Documents for
 * entries the game no longer has are removed.
 */
export function push(script: Script, held: Record<string, Held>): Write[] {
  const out: Write[] = [];
  const edits = editedOnPage(held);
  for (const { id, data } of editorDocs(script)) {
    const h = held[id];
    if (!h) { out.push({ op: 'set', id, data }); continue; }
    const want: Partial<EditorDoc> = { ...data };
    // an edit on the page stays, unless the file has caught up with it
    if (id in edits && !same(edits[id], data.game)) delete want.lines;
    const change: Partial<EditorDoc> = {};
    for (const key of Object.keys(want) as Array<keyof EditorDoc>) {
      const now = h.data[key], next = want[key];
      const equal = Array.isArray(next) ? same(next, strings(now)) : now === next;
      if (!equal) (change as Record<string, unknown>)[key] = next;
    }
    if (Object.keys(change).length) out.push({ op: 'merge', id, data: change, ifVersion: h.version });
  }
  const known = rows();
  for (const [id, h] of Object.entries(held)) if (!known.has(id)) out.push({ op: 'delete', id, ifVersion: h.version });
  return out;
}

/** Read a listing of the editor's documents: one JSON object a line, each with `id`, `data` and `version`. */
export function readListing(text: string): Record<string, Held> {
  const out: Record<string, Held> = {};
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line.startsWith('{')) continue;
    let row: unknown;
    try { row = JSON.parse(line); } catch { continue; }
    const r = row as { id?: unknown; data?: unknown; version?: unknown };
    if (typeof r.id !== 'string' || typeof r.version !== 'number' || !r.data || typeof r.data !== 'object') continue;
    out[r.id.replace(/^script\//, '')] = { data: r.data as Held['data'], version: r.version };
  }
  return out;
}

/** The script file's text: two spaces in, one line of the script on each line of the file. */
export function scriptText(script: Script): string {
  const body = Object.entries(script).map(([id, lines]) =>
    `  ${JSON.stringify(id)}: ${lines.length ? `[\n${lines.map(l => `    ${JSON.stringify(l)}`).join(',\n')}\n  ]` : '[]'}`);
  return `{\n${body.join(',\n')}\n}\n`;
}
