// Model files: the HD stage's models (buildings, trees, furniture boxes) are stored as glTF 2.0 binaries (.glb)
// under assets/models/, one file for each sprite that has a model, named like the sprite (assets/props/inn.png has
// assets/models/props/inn.glb). glTF is the standard file for 3D models, so a file opens in Blender or any glTF viewer,
// wearing its sprite. They are made by `npm run models` (scripts/models.ts) from their source in art-src/models/;
// the game only reads them. This module writes and reads the files and knows nothing of the game.
//
// How a model is laid out in a file:
// - Each shape of the sprite is one scene (a tree has several shapes; most sprites have one). A scene has a root node
//   (scaled 1/32, so a tile is a metre in a viewer) with a node "faces" and, if it has any, a node "windows".
// - A face is a quad: four corners (top left, top right, bottom left, bottom right) and two triangles, 0 1 2 and 2 1 3.
//   A triangle face repeats its top corner. Faces keep their order: a mesh has one primitive for each run of faces
//   that wear the same picture.
// - Places are the stage's map pixels: a corner X right, Y back (away from the viewer) and H up is glTF (X, H, -Y).
// - TEXCOORD_0 is in the sprite's own pixels; the material's KHR_texture_transform scales it to the picture, so a
//   viewer shows the sprite on it, and the game reads the pixels exactly.
// - Each corner also carries _SHADE (how bright its face is, 1 faces the light), _SWAY (pixels it moves in the wind)
//   and _FLAT (1: the face throws no shadow), glTF's way of adding data of one's own.
// - A scene's `extras` hold the sprite's foot point the shape was fitted to: a corner (0, 0, 0) lands on that pixel.
// - The file's `extras` hold the sprite's path, its size and foot point when a box was fitted to it, and `hinge`
//   (how high up a tree's trunk it hinges when felled).
import { isList, isRecord } from '../guards';
import { must } from '../must';

export type V = [number, number, number];
export type UV = [number, number];
/** One flat face: corners top left, top right, bottom left, bottom right (a triangle repeats its top), and how bright it is (1 faces the light). `tex` names another sprite it wears than the model's own. */
export interface Face { p: [V, V, V, V]; uv: [UV, UV, UV, UV]; shade: number; sway?: [number, number, number, number]; flat?: boolean; tex?: string }
/** A model: its faces, its windows that light up at night, and the sprite's foot point it was fitted to (where (0, 0, 0) lands on the sprite). */
export interface Model { faces: Face[]; windows: Face[]; foot?: UV }
/** What a file holds: the sprite it is made from, the shapes, and what else was noted. */
export interface ModelFile { sprite: string; shapes: Model[]; names: string[]; size?: { w: number; h: number; fx: number; fy: number }; hinge?: number }

const FLOAT = 5126, U16 = 5123, U32 = 5125, ARRAY = 34962, ELEMENTS = 34963, NEAREST = 9728, CLAMP = 33071;

interface Json {
  asset: { version: string; generator: string };
  extras: { sprite: string; size?: ModelFile['size']; hinge?: number };
  extensionsUsed: string[];
  scene: number; scenes: Array<{ name: string; nodes: number[]; extras?: { foot: UV } }>;
  nodes: Array<{ name: string; children?: number[]; mesh?: number; scale?: V }>;
  meshes: Array<{ name: string; primitives: Array<{ attributes: Record<string, number>; indices: number; material: number }> }>;
  materials: Array<{ name: string; doubleSided: boolean; alphaMode: string; alphaCutoff: number; pbrMetallicRoughness: { baseColorTexture: { index: number; extensions: { KHR_texture_transform: { scale: UV } } }; metallicFactor: number }; extensions: { KHR_materials_unlit: Record<string, never> } }>;
  textures: Array<{ source: number; sampler: number }>;
  samplers: Array<{ magFilter: number; minFilter: number; wrapS: number; wrapT: number }>;
  images: Array<{ uri: string; name: string }>;
  accessors: Array<{ bufferView: number; componentType: number; count: number; type: string; min?: number[]; max?: number[] }>;
  bufferViews: Array<{ buffer: number; byteOffset: number; byteLength: number; target: number }>;
  buffers: Array<{ byteLength: number }>;
}

/**
 * Write a model file. `sprites` gives each picture a face can wear, by path ("props/inn.png"), with its size in
 * pixels: the model's own sprite and any `tex` its faces name. `sprite` is the model's own.
 */
export function writeModel(file: ModelFile, sprites: Record<string, { w: number; h: number }>): Uint8Array {
  const json: Json = {
    asset: { version: '2.0', generator: 'Spellhaven scripts/models.ts' },
    extras: { sprite: file.sprite, ...(file.size ? { size: file.size } : {}), ...(file.hinge !== undefined ? { hinge: file.hinge } : {}) },
    extensionsUsed: ['KHR_materials_unlit', 'KHR_texture_transform'],
    scene: 0, scenes: [], nodes: [], meshes: [], materials: [], textures: [], samplers: [{ magFilter: NEAREST, minFilter: NEAREST, wrapS: CLAMP, wrapT: CLAMP }], images: [],
    accessors: [], bufferViews: [], buffers: [],
  };
  const chunks: Uint8Array[] = [];
  let length = 0;
  const view = (data: Float32Array | Uint16Array | Uint32Array, target: number): number => {
    const bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    json.bufferViews.push({ buffer: 0, byteOffset: length, byteLength: bytes.length, target });
    chunks.push(bytes); length += bytes.length;
    const pad = (4 - length % 4) % 4;
    if (pad) { chunks.push(new Uint8Array(pad)); length += pad; }
    return json.bufferViews.length - 1;
  };
  const accessor = (data: Float32Array | Uint16Array | Uint32Array, type: string, size: number, target: number): number => {
    const a: Json['accessors'][number] = { bufferView: view(data, target), componentType: data instanceof Float32Array ? FLOAT : data instanceof Uint16Array ? U16 : U32, count: data.length / size, type };
    if (target === ARRAY && type !== 'VEC2' || type === 'VEC3') {
      const min: number[] = [], max: number[] = [];
      for (let k = 0; k < size; k++) { let lo = Infinity, hi = -Infinity; for (let i = k; i < data.length; i += size) { const x = data[i]; if (x === undefined) continue; lo = Math.min(lo, x); hi = Math.max(hi, x); } min.push(lo); max.push(hi); }
      a.min = min; a.max = max;
    }
    json.accessors.push(a);
    return json.accessors.length - 1;
  };
  const materialOf = new Map<string, number>();
  const material = (path: string): number => {
    let m = materialOf.get(path);
    if (m !== undefined) return m;
    const s = sprites[path];
    if (!s) throw new Error(`${file.sprite}: no size for ${path}`);
    // from assets/models/<dir>/<name>.glb back to assets/<path>
    const up = '../'.repeat(file.sprite.split('/').length);
    json.images.push({ uri: up + path, name: path });
    json.textures.push({ source: json.images.length - 1, sampler: 0 });
    json.materials.push({
      name: path, doubleSided: true, alphaMode: 'MASK', alphaCutoff: 0.04,
      pbrMetallicRoughness: { baseColorTexture: { index: json.textures.length - 1, extensions: { KHR_texture_transform: { scale: [1 / s.w, 1 / s.h] } } }, metallicFactor: 0 },
      extensions: { KHR_materials_unlit: {} },
    });
    m = json.materials.length - 1;
    materialOf.set(path, m);
    return m;
  };
  const mesh = (name: string, faces: Face[]): number => {
    const prims: Json['meshes'][number]['primitives'] = [];
    for (let i = 0; i < faces.length;) {
      // a run of faces wearing the same picture
      const tex = must(faces[i], 'face').tex ?? file.sprite;
      let j = i;
      while (j < faces.length && (faces[j]?.tex ?? file.sprite) === tex) j++;
      const run = faces.slice(i, j), n = run.length * 4;
      const pos = new Float32Array(n * 3), uv = new Float32Array(n * 2), shade = new Float32Array(n), sway = new Float32Array(n), flat = new Float32Array(n);
      const idx = n > 65535 ? new Uint32Array(run.length * 6) : new Uint16Array(run.length * 6);
      run.forEach((f, q) => {
        f.p.forEach((p, c) => {
          const v = q * 4 + c, t = must(f.uv[c], `${file.sprite}: a corner's uv`);
          pos[v * 3] = p[0]; pos[v * 3 + 1] = p[2]; pos[v * 3 + 2] = -p[1];
          uv[v * 2] = t[0]; uv[v * 2 + 1] = t[1];
          shade[v] = f.shade; sway[v] = f.sway?.[c] ?? 0; flat[v] = f.flat ? 1 : 0;
        });
        idx.set([q * 4, q * 4 + 1, q * 4 + 2, q * 4 + 2, q * 4 + 1, q * 4 + 3], q * 6);
      });
      const attributes: Record<string, number> = { POSITION: accessor(pos, 'VEC3', 3, ARRAY), TEXCOORD_0: accessor(uv, 'VEC2', 2, ARRAY), _SHADE: accessor(shade, 'SCALAR', 1, ARRAY) };
      if (sway.some(x => x !== 0)) attributes._SWAY = accessor(sway, 'SCALAR', 1, ARRAY);
      if (flat.some(x => x !== 0)) attributes._FLAT = accessor(flat, 'SCALAR', 1, ARRAY);
      prims.push({ attributes, indices: accessor(idx, 'SCALAR', 1, ELEMENTS), material: material(tex) });
      i = j;
    }
    json.meshes.push({ name, primitives: prims });
    return json.meshes.length - 1;
  };
  file.shapes.forEach((m, s) => {
    const kids: number[] = [], name = must(file.names[s], `${file.sprite}: the name of shape ${s}`);
    json.nodes.push({ name: 'faces', mesh: mesh(`${name} faces`, m.faces) }); kids.push(json.nodes.length - 1);
    if (m.windows.length) { json.nodes.push({ name: 'windows', mesh: mesh(`${name} windows`, m.windows) }); kids.push(json.nodes.length - 1); }
    json.nodes.push({ name, children: kids, scale: [1 / 32, 1 / 32, 1 / 32] });
    json.scenes.push({ name, nodes: [json.nodes.length - 1], ...(m.foot ? { extras: { foot: m.foot } } : {}) });
  });
  json.buffers.push({ byteLength: length });
  // the binary file: a header, the JSON (padded with spaces) and the data (padded with zeros)
  let text = new TextEncoder().encode(JSON.stringify(json));
  const jpad = (4 - text.length % 4) % 4;
  if (jpad) { const t = new Uint8Array(text.length + jpad).fill(0x20); t.set(text); text = t; }
  const out = new Uint8Array(12 + 8 + text.length + 8 + length), dv = new DataView(out.buffer);
  dv.setUint32(0, 0x46546c67, true); dv.setUint32(4, 2, true); dv.setUint32(8, out.length, true);
  dv.setUint32(12, text.length, true); dv.setUint32(16, 0x4e4f534a, true); out.set(text, 20);
  let at = 20 + text.length;
  dv.setUint32(at, length, true); dv.setUint32(at + 4, 0x004e4942, true); at += 8;
  for (const c of chunks) { out.set(c, at); at += c.length; }
  return out;
}

// Reading checks every part of the file it uses, and throws naming what is missing or of the wrong kind.
const obj = (v: unknown, what: string): Record<string, unknown> => { if (!isRecord(v)) throw new Error(`model file: ${what} is not an object`); return v; };
const arr = (v: unknown, what: string): unknown[] => { if (!isList(v)) throw new Error(`model file: ${what} is not a list`); return v; };
const num = (v: unknown, what: string): number => { if (typeof v !== 'number') throw new Error(`model file: ${what} is not a number`); return v; };
const text = (v: unknown, what: string): string => { if (typeof v !== 'string') throw new Error(`model file: ${what} is not a string`); return v; };
const pair = (v: unknown, what: string): UV => { const a = arr(v, what); return [num(a[0], what), num(a[1], what)]; };
/** A number of a list read off the file: there, or the file is broken. */
const nth = (a: ArrayLike<number>, i: number): number => must(a[i], `model file: number ${i} of a list`);

/** Read a model file written by `writeModel`. */
export function readModel(bytes: Uint8Array): ModelFile {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (dv.getUint32(0, true) !== 0x46546c67) throw new Error('not a glb file');
  const jlen = dv.getUint32(12, true);
  const json = obj(JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jlen))), 'the JSON');
  const bin = 20 + jlen + 8;
  const accessors = arr(json.accessors, 'accessors'), views = arr(json.bufferViews, 'bufferViews'), meshes = arr(json.meshes, 'meshes'), nodes = arr(json.nodes, 'nodes');
  const materials = arr(json.materials, 'materials'), textures = arr(json.textures, 'textures'), images = arr(json.images, 'images');
  const read = (i: number): Float32Array | Uint16Array | Uint32Array => {
    const a = obj(accessors[i], `accessor ${i}`), v = obj(views[num(a.bufferView, 'bufferView')], `the bufferView of accessor ${i}`);
    const type = text(a.type, 'accessor type'), comp = num(a.componentType, 'componentType');
    const at = bytes.byteOffset + bin + (v.byteOffset === undefined ? 0 : num(v.byteOffset, 'byteOffset'));
    const n = num(a.count, 'count') * (type === 'VEC3' ? 3 : type === 'VEC2' ? 2 : 1);
    // copied, so each list starts where its kind of number needs it to
    const raw = bytes.buffer.slice(at, at + num(v.byteLength, 'byteLength'));
    return comp === FLOAT ? new Float32Array(raw, 0, n) : comp === U16 ? new Uint16Array(raw, 0, n) : new Uint32Array(raw, 0, n);
  };
  const extras = obj(json.extras, 'extras'), sprite = text(extras.sprite, 'extras.sprite');
  const facesOf = (mesh: number): Face[] => {
    const out: Face[] = [];
    for (const pv of arr(obj(meshes[mesh], `mesh ${mesh}`).primitives, 'primitives')) {
      const prim = obj(pv, 'primitive'), att = obj(prim.attributes, 'attributes');
      const pos = read(num(att.POSITION, 'POSITION')), uv = read(num(att.TEXCOORD_0, 'TEXCOORD_0')), shade = read(num(att._SHADE, '_SHADE'));
      const sway = att._SWAY !== undefined ? read(num(att._SWAY, '_SWAY')) : null, flat = att._FLAT !== undefined ? read(num(att._FLAT, '_FLAT')) : null;
      const mat = obj(materials[num(prim.material, 'material')], 'material');
      const tx = obj(textures[num(obj(obj(mat.pbrMetallicRoughness, 'pbrMetallicRoughness').baseColorTexture, 'baseColorTexture').index, 'texture index')], 'texture');
      const tex = text(obj(images[num(tx.source, 'texture source')], 'image').name, 'image name');
      for (let v = 0; v < pos.length / 3; v += 4) {
        const corner = (c: number): V => [nth(pos, (v + c) * 3), -nth(pos, (v + c) * 3 + 2), nth(pos, (v + c) * 3 + 1)];
        const at = (c: number): UV => [nth(uv, (v + c) * 2), nth(uv, (v + c) * 2 + 1)];
        const f: Face = { p: [corner(0), corner(1), corner(2), corner(3)], uv: [at(0), at(1), at(2), at(3)], shade: nth(shade, v) };
        if (sway) {
          const s: [number, number, number, number] = [nth(sway, v), nth(sway, v + 1), nth(sway, v + 2), nth(sway, v + 3)];
          if (s.some(x => x !== 0)) f.sway = s;
        }
        if (flat && nth(flat, v)) f.flat = true;
        if (tex !== sprite) f.tex = tex;
        out.push(f);
      }
    }
    return out;
  };
  const shapes: Model[] = [], names: string[] = [];
  for (const sv of arr(json.scenes, 'scenes')) {
    const sc = obj(sv, 'scene'), root = obj(nodes[num(arr(sc.nodes, 'scene nodes')[0], 'scene node')], 'root node');
    const se = sc.extras === undefined ? undefined : obj(sc.extras, 'scene extras');
    const m: Model = { faces: [], windows: [], ...(se?.foot !== undefined ? { foot: pair(se.foot, 'foot') } : {}) };
    for (const k of root.children === undefined ? [] : arr(root.children, 'children')) {
      const n = obj(nodes[num(k, 'child')], 'node');
      if (n.mesh === undefined) continue;
      const faces = facesOf(num(n.mesh, 'mesh'));
      if (n.name === 'windows') m.windows = faces; else m.faces = faces;
    }
    shapes.push(m); names.push(text(sc.name, 'scene name'));
  }
  const size = extras.size === undefined ? undefined : obj(extras.size, 'extras.size');
  return {
    sprite, shapes, names,
    ...(size ? { size: { w: num(size.w, 'size.w'), h: num(size.h, 'size.h'), fx: num(size.fx, 'size.fx'), fy: num(size.fy, 'size.fy') } } : {}),
    ...(extras.hinge !== undefined ? { hinge: num(extras.hinge, 'hinge') } : {}),
  };
}
