// A figure: a character modelled in 3D as a set of rigid parts hung on a small skeleton, and the file it is kept in.
//
// The file is a glTF binary (.glb), so any 3D viewer opens it: one mesh, with four extra numbers a corner that the
// game needs (`_PART`: which bone it rides, which material it wears, which inked part it belongs to, how open it lies), and the skeleton
// and the materials in the mesh's `extras`. art-src/forge/ makes them (`npm run forge`), engine/figures.ts draws them.
//
// Places are in game pixels, y up, x to the viewer's right and z toward the viewer when the figure faces south.
import { isRecord } from '../guards';

export type P3 = readonly [number, number, number];
/** A joint: what it hangs from (its index, -1 for none) and where it turns, in the figure's standing pose. */
export interface Bone { name: string; parent: number; at: P3 }
/** A colour in three tones, each 0 to 255, and how much it shines by itself (0 to 1). */
export interface Paint { name: string; light: P3; base: P3; dark: P3; glow: number }
export interface Figure {
  name: string;
  /** How tall it stands, for what hangs over its head. */
  tall: number;
  /** Flat-faced (made of cubes): lit a face at a time instead of smoothly. */
  flat: boolean;
  bones: Bone[];
  paints: Paint[];
  /** Three numbers a corner. */
  pos: Float32Array; nrm: Float32Array;
  /** Three numbers a corner: bone, paint, inked part. */
  part: Uint8Array;
  /** One number a corner, if worked out: how open it lies, 255 in the open and less in a nook where little light comes. */
  shade?: Uint8Array;
  index: Uint32Array;
}

const GLB = 0x46546c67, JSON_CHUNK = 0x4e4f534a, BIN_CHUNK = 0x004e4942;
const BYTE = 5120, UBYTE = 5121, SHORT = 5122, USHORT = 5123, UINT = 5125;
/** Corners are kept as whole 64ths of a pixel: two bytes each, and finer than anyone can see. */
const FINE = 64;

/** The glTF binary for a figure. */
export function writeFigure(f: Figure): Uint8Array {
  // three numbers a corner, in rows padded to a multiple of four bytes as a glTF file wants
  const n = f.pos.length / 3, pos = new Int16Array(n * 4), nrm = new Int8Array(n * 4), part = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) {
    pos[i * 4 + k] = Math.round((f.pos[i * 3 + k] ?? 0) * FINE); nrm[i * 4 + k] = Math.round((f.nrm[i * 3 + k] ?? 0) * 127); part[i * 4 + k] = f.part[i * 3 + k] ?? 0; part[i * 4 + 3] = f.shade?.[i] ?? 255;
  }
  const small = n < 65536, index = small ? new Uint16Array(f.index) : f.index;
  const views: Uint8Array[] = [pos, nrm, part, index].map(a => new Uint8Array(a.buffer, a.byteOffset, a.byteLength));
  let at = 0;
  const bufferViews = views.map((v, i) => { const o = at; at += Math.ceil(v.byteLength / 4) * 4; return { buffer: 0, byteOffset: o, byteLength: v.byteLength, target: i === 3 ? 34963 : 34962, ...(i === 3 ? {} : { byteStride: i === 0 ? 8 : 4 }) }; });
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  pos.forEach((v, i) => { const k = i % 4; if (k === 3) return; lo[k] = Math.min(lo[k] ?? v, v); hi[k] = Math.max(hi[k] ?? v, v); });
  const json = {
    asset: { version: '2.0', generator: 'spellhaven forge' },
    scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, name: f.name, scale: [1 / FINE, 1 / FINE, 1 / FINE] }],
    extensionsUsed: ['KHR_mesh_quantization'], extensionsRequired: ['KHR_mesh_quantization'],
    meshes: [{ name: f.name, primitives: [{ attributes: { POSITION: 0, NORMAL: 1, _PART: 2 }, indices: 3 }], extras: { tall: f.tall, flat: f.flat, bones: f.bones, paints: f.paints } }],
    accessors: [
      { bufferView: 0, componentType: SHORT, count: n, type: 'VEC3', min: lo, max: hi },
      { bufferView: 1, componentType: BYTE, normalized: true, count: n, type: 'VEC3' },
      { bufferView: 2, componentType: UBYTE, count: n, type: 'VEC4' },
      { bufferView: 3, componentType: small ? USHORT : UINT, count: f.index.length, type: 'SCALAR' },
    ],
    bufferViews, buffers: [{ byteLength: at }],
  };
  const text = new TextEncoder().encode(JSON.stringify(json)), jl = Math.ceil(text.length / 4) * 4;
  const out = new Uint8Array(12 + 8 + jl + 8 + at), d = new DataView(out.buffer);
  d.setUint32(0, GLB, true); d.setUint32(4, 2, true); d.setUint32(8, out.length, true);
  d.setUint32(12, jl, true); d.setUint32(16, JSON_CHUNK, true);
  out.fill(0x20, 20, 20 + jl); out.set(text, 20);
  d.setUint32(20 + jl, at, true); d.setUint32(24 + jl, BIN_CHUNK, true);
  let o = 28 + jl;
  for (const v of views) { out.set(v, o); o += Math.ceil(v.byteLength / 4) * 4; }
  return out;
}

const isNum = (v: unknown): v is number => typeof v === 'number';
const isP3 = (v: unknown): v is P3 => Array.isArray(v) && v.length === 3 && v.every(isNum);
const isBone = (v: unknown): v is Bone => isRecord(v) && typeof v.name === 'string' && isNum(v.parent) && isP3(v.at);
const isPaint = (v: unknown): v is Paint => isRecord(v) && typeof v.name === 'string' && isP3(v.light) && isP3(v.base) && isP3(v.dark) && isNum(v.glow);

/** Read back what `writeFigure` wrote. Only that layout: this is no general glTF reader. */
export function readFigure(bytes: Uint8Array): Figure {
  const d = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (d.getUint32(0, true) !== GLB) throw new Error('not a glTF binary');
  const jl = d.getUint32(12, true), root: unknown = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jl)));
  const list = (v: unknown, key: string): unknown[] => { const a = isRecord(v) ? v[key] : undefined; return Array.isArray(a) ? a : []; };
  const mesh = list(root, 'meshes')[0], extras = isRecord(mesh) ? mesh.extras : undefined;
  if (!isRecord(mesh) || !isRecord(extras)) throw new Error('not a figure');
  const bones = list(extras, 'bones'), paints = list(extras, 'paints');
  if (!bones.every(isBone) || !paints.every(isPaint)) throw new Error('a figure with a broken skeleton or paints');
  const views = list(root, 'bufferViews'), bin = 28 + jl;
  const cut = (i: number): ArrayBuffer => {
    const v = views[i];
    if (!isRecord(v) || !isNum(v.byteOffset) || !isNum(v.byteLength)) throw new Error('a figure with a part missing');
    return bytes.slice(bin + v.byteOffset, bin + v.byteOffset + v.byteLength).buffer;
  };
  const wp = new Int16Array(cut(0)), wn = new Int8Array(cut(1)), wide = new Uint8Array(cut(2)), n = wide.length / 4;
  const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), part = new Uint8Array(n * 3), shade = new Uint8Array(n);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { pos[i * 3 + k] = (wp[i * 4 + k] ?? 0) / FINE; nrm[i * 3 + k] = (wn[i * 4 + k] ?? 0) / 127; part[i * 3 + k] = wide[i * 4 + k] ?? 0; }
  for (let i = 0; i < n; i++) shade[i] = wide[i * 4 + 3] ?? 255;
  const index = n < 65536 ? new Uint32Array(new Uint16Array(cut(3))) : new Uint32Array(cut(3));
  return {
    name: typeof mesh.name === 'string' ? mesh.name : '', tall: isNum(extras.tall) ? extras.tall : 40, flat: extras.flat === true, bones, paints,
    pos, nrm, part, shade, index,
  };
}
