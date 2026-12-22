// What the asset lab shows, worked out from the asset registry alone: the list of registered file paths and the
// parsed JSON files. Nothing here names a particular asset, so a new sprite, character sheet, effect, sound or model
// turns up in the lab as soon as its file is under assets/. Pure (no DOM, no drawing), so it is tested in Node.

export type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
export type JsonObject = { [k: string]: Json };

export const AUDIO_EXT = /\.(mp3|ogg|wav|m4a|webm)$/i;
const isObject = (v: unknown): v is JsonObject => typeof v === 'object' && v !== null && !Array.isArray(v);

/** A PNG under assets/. */
export interface SpriteEntry { path: string; group: string; name: string }

/** One clip of a character sheet file such as characters/mage/mage.json. */
export interface ClipEntry {
  /** The JSON file that describes the sheet. */
  json: string;
  /** "mage: walk" */
  name: string;
  clip: string;
  /** The directions it has art for, in the file's own order. */
  dirs: string[];
}

/** One entry of an effect table such as fx/effects.json. */
export interface EffectEntry { json: string; table: string; name: string }

/** One sound: an entry of a sound table, or an audio file no table names. */
export interface SoundEntry {
  name: string;
  /** Audio files, relative to assets/. */
  files: string[];
  /** Where its settings live, when a JSON table lists it. */
  json?: string; table?: string; key?: string;
}

/** A model file under assets/models/ (a .glb), and the sprite it is made from and wears. */
export interface ModelEntry { path: string; sprite: string; name: string }

export interface Catalogue { sprites: SpriteEntry[]; clips: ClipEntry[]; effects: EffectEntry[]; sounds: SoundEntry[]; models: ModelEntry[] }

/** "props/well.png" is in group "props" and is called "well". */
const split = (path: string): { group: string; name: string } => {
  const i = path.lastIndexOf('/');
  return { group: i < 0 ? '' : path.slice(0, i), name: path.slice(i + 1).replace(/\.[^.]+$/, '') };
};

/** A clip inside a character sheet file: an object that names a sheet image. */
const isClip = (v: Json | undefined): v is JsonObject & { sheet: string } => isObject(v) && typeof v.sheet === 'string';
/** A character sheet file: it gives a cell size and at least one clip. */
export const isCharacterSheet = (v: unknown): v is JsonObject => isObject(v) && typeof v.cell === 'number' && Object.values(v).some(isClip);
/** An effect sheet entry: an image cut into frames. */
export const isEffectDef = (v: Json): v is JsonObject => isObject(v) && typeof v.file === 'string' && /\.png$/i.test(v.file)
  && typeof v.frameWidth === 'number' && typeof v.frameHeight === 'number' && typeof v.frames === 'number';
/** The audio files a table entry names, under "file" or "files". */
export function soundFiles(v: Json): string[] {
  if (!isObject(v)) return [];
  const all = [v.file, ...(Array.isArray(v.files) ? v.files : [])];
  return all.filter((f): f is string => typeof f === 'string' && AUDIO_EXT.test(f));
}

/** The maps of entries inside a JSON file: the file itself (table "") and each object one level down. */
function tables(data: unknown): Array<{ table: string; rows: JsonObject }> {
  if (!isObject(data)) return [];
  const out = [{ table: '', rows: data }];
  for (const [k, v] of Object.entries(data)) if (isObject(v)) out.push({ table: k, rows: v });
  return out;
}

/** The directions a clip has art for. A strip with one frame per direction lists them under "columns". */
export function clipDirs(sheet: JsonObject, clip: string): string[] {
  const c = sheet[clip];
  const list = isObject(c) && Array.isArray(c.columns) ? c.columns : Array.isArray(sheet.rows) ? sheet.rows : [];
  return list.filter((d): d is string => typeof d === 'string');
}

/** Sort everything the registry holds into the lab's five lists. */
export function buildCatalogue(paths: readonly string[], data: Readonly<Record<string, unknown>>): Catalogue {
  const sprites = paths.filter(p => /\.png$/i.test(p)).sort().map(path => ({ path, ...split(path) }));
  const clips: ClipEntry[] = [], effects: EffectEntry[] = [], sounds: SoundEntry[] = [];
  const named = new Set<string>();
  for (const json of Object.keys(data).sort()) {
    const d = data[json];
    if (isCharacterSheet(d)) {
      for (const [clip, v] of Object.entries(d)) if (isClip(v)) clips.push({ json, name: `${split(json).name}: ${clip}`, clip, dirs: clipDirs(d, clip) });
      continue;
    }
    for (const { table, rows } of tables(d)) for (const [key, v] of Object.entries(rows)) {
      if (isEffectDef(v)) effects.push({ json, table, name: key });
      const files = soundFiles(v);
      if (files.length) { sounds.push({ name: key, files, json, table, key }); files.forEach(f => named.add(f)); }
    }
  }
  for (const path of paths.filter(p => AUDIO_EXT.test(p) && !named.has(p)).sort()) sounds.push({ name: path.replace(AUDIO_EXT, ''), files: [path] });
  // a model file is named like its sprite: models/props/inn.glb is made from props/inn.png
  const models = paths.filter(p => /^models\/.*\.glb$/i.test(p)).sort().map(path => ({ path, sprite: path.replace(/^models\//, '').replace(/\.glb$/i, '.png'), name: path.replace(/^models\//, '').replace(/\.glb$/i, '') }));
  return { sprites, clips, effects, sounds, models };
}

/** Where one frame of a clip sits in its sheet, and where it goes in the character's cell. */
export interface FrameRect { sheet: string; sx: number; sy: number; size: number; /** Offset inside the character's cell. */ pad: number }

/**
 * The frame of a clip showing after `t` steps. Two layouts exist: a grid with one row per direction and the
 * clip's frames across (walk, cast), and a strip with a single frame per direction (idle, under "columns").
 * A smaller cell than the character's is centred in it, as drawMage (scenes/characterView.ts) does. Null when the clip has no
 * art for the direction.
 */
export function clipFrame(sheet: JsonObject, clip: string, dir: string, t: number, stepHz: number): (FrameRect & { frame: number; frames: number }) | null {
  const c = sheet[clip];
  if (!isClip(c) || typeof sheet.cell !== 'number') return null;
  const size = typeof c.cell === 'number' ? c.cell : sheet.cell;
  const at = clipDirs(sheet, clip).indexOf(dir);
  if (at < 0 || size <= 0) return null;
  const base = { sheet: c.sheet, size, pad: (sheet.cell - size) / 2 };
  if (Array.isArray(c.columns)) return { ...base, sx: at * size, sy: 0, frame: 0, frames: 1 };
  const frames = Math.max(1, typeof c.frames === 'number' ? Math.floor(c.frames) : 1);
  const fps = typeof c.fps === 'number' ? c.fps : 0;
  const frame = ((Math.floor(t * fps / stepHz) % frames) + frames) % frames;
  return { ...base, sx: frame * size, sy: at * size, frame, frames };
}

/** What is wrong with an effect entry, given its image's size. Empty when its layout adds up. */
export function effectProblems(def: object, image: { width: number; height: number } | null): string[] {
  const n = (k: string): number => { const v: unknown = Reflect.get(def, k); return typeof v === 'number' ? v : NaN; };
  const out: string[] = [];
  for (const k of ['frameWidth', 'frameHeight', 'frames', 'columns', 'fps']) if (!(n(k) > 0)) out.push(`${k} must be more than 0`);
  if (out.length || !image) return out;
  const rows = Math.ceil(n('frames') / n('columns'));
  if (n('columns') * n('frameWidth') > image.width) out.push(`${n('columns')} columns of ${n('frameWidth')}px are wider than the ${image.width}px sheet`);
  if (rows * n('frameHeight') > image.height) out.push(`${rows} rows of ${n('frameHeight')}px are taller than the ${image.height}px sheet`);
  return out;
}

// ---- edits ----

export type Path = Array<string | number>;

/** Every value that can be edited in place, with the path to it, in file order. */
export function fields(v: Json, at: Path = []): Array<{ path: Path; value: number | boolean | string }> {
  if (typeof v === 'number' || typeof v === 'boolean' || typeof v === 'string') return [{ path: at, value: v }];
  if (Array.isArray(v)) return v.flatMap((x, i) => fields(x, [...at, i]));
  if (isObject(v)) return Object.entries(v).flatMap(([k, x]) => fields(x, [...at, k]));
  return [];
}

export const getAt = (root: Json, path: Path): Json | undefined =>
  path.reduce<Json | undefined>((o, k) => (Array.isArray(o) ? o[Number(k)] : isObject(o) ? o[k] : undefined), root);

/** Set a value in place. The object keeps its identity, so code holding it sees the edit. */
export function setAt(root: Json, path: Path, value: Json): void {
  const parent = getAt(root, path.slice(0, -1)), key = path[path.length - 1];
  if (key === undefined) throw new Error('nothing at an empty path');
  if (Array.isArray(parent)) parent[Number(key)] = value;
  else if (isObject(parent)) parent[key] = value;
  else throw new Error(`nothing at ${path.join('.')}`);
}

/** Copy every value of `from` into `into`, keeping `into` and the objects inside it as the same objects. */
export function restore(into: Json, from: Json): void {
  for (const f of fields(from)) if (getAt(into, f.path) !== f.value) setAt(into, f.path, f.value);
}

/** The paths whose values differ between two copies of a file, as dotted text. */
export const changes = (now: Json, before: Json): string[] =>
  fields(now).filter(f => getAt(before, f.path) !== f.value).map(f => f.path.join('.'));

// ---- writing a file back ----

/**
 * JSON text in the layout the file already uses, so saving one tweak changes one line. A file that keeps small
 * objects and plain lists on one line (the character sheets) stays that way; any other is written with every
 * value on its own line (the effect table, the UI kit).
 */
export function formatLike(oldText: string, data: Json): string {
  const indent = /\n( +)\S/.exec(oldText)?.[1]?.length ?? 2;
  const end = oldText.endsWith('\n') ? '\n' : '';
  const spread = JSON.stringify(data, null, indent) + end;
  let wasSpread = true;
  try { // a whole number a script wrote as "1.0" comes back as "1" either way (inside a string it is text, and stays)
    wasSpread = JSON.stringify(JSON.parse(oldText), null, indent) + end === oldText.replace(/"(?:[^"\\]|\\.)*"|(\d)\.0(?=[,\s])/g, (all: string, whole?: string) => whole ?? all); } catch { /* a new or broken file */ }
  if (wasSpread) return spread;
  const flat = (v: Json): v is null | boolean | number | string => v === null || typeof v !== 'object';
  const print = (v: Json, depth: number): string => {
    if (flat(v)) return JSON.stringify(v);
    const pad = ' '.repeat(indent * (depth + 1)), close = ' '.repeat(indent * depth);
    if (Array.isArray(v)) {
      if (v.every(flat)) return `[${v.map(x => JSON.stringify(x)).join(', ')}]`;
      return `[\n${v.map(x => pad + print(x, depth + 1)).join(',\n')}\n${close}]`;
    }
    const entries = Object.entries(v);
    if (!entries.length) return '{}';
    if (depth > 0 && entries.every(([, x]) => flat(x))) return `{ ${entries.map(([k, x]) => `${JSON.stringify(k)}: ${JSON.stringify(x)}`).join(', ')} }`;
    return `{\n${entries.map(([k, x]) => `${pad}${JSON.stringify(k)}: ${print(x, depth + 1)}`).join(',\n')}\n${close}}`;
  };
  return print(data, 0) + end;
}

/** The file a save may write: an existing kind of file (JSON) under assets/, with no way out of the folder. */
export const savePath = (path: unknown): string | null =>
  typeof path === 'string' && /^[\w-]+(\/[\w.-]+)*\.json$/.test(path) && !path.split('/').some(s => s.startsWith('.')) ? path : null;
