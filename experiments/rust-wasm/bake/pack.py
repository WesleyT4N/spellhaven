# Pack the captured town into what the Rust slice embeds: town.bin (deflated little-endian numbers) and a cropped atlas.
# Run after capture.mjs:  python3 experiments/rust-wasm/bake/pack.py
import json, struct, zlib, os
from PIL import Image
here = os.path.dirname(os.path.abspath(__file__)); out = os.path.join(here, '..', 'baked')
cap = json.load(open(os.path.join(out, 'capture.json')))
sol = json.load(open(os.path.join(out, 'solids.json')))
F, V = 9, 6
def quads(flat):
    # six corners a quad (0 1 2 2 1 3) back to its four
    q = []
    for i in range(0, len(flat), F * V):
        v = [flat[i + k * F: i + k * F + F] for k in range(V)]
        q.append(v[0] + v[1] + v[2] + v[5])
    return q
lists = [quads(cap['panels']), quads(cap['cards']), quads(cap['shadows'])]
b = bytearray()
b += struct.pack('<4I', sol['cols'], sol['rows'], int(sol['start']['x']), int(sol['start']['y']))
g = cap['grid']; b += struct.pack('<2I', g['w'], g['h']) + bytes(g['data'])
b += struct.pack('<I', len(sol['solids']))
for s in sol['solids']: b += struct.pack('<5f', *s)
for l in lists:
    b += struct.pack('<I', len(l))
    for q in l: b += struct.pack('<36f', *q)
raw = bytes(b); packed = zlib.compress(raw, 9)[2:-4]  # raw deflate
open(os.path.join(out, 'town.bin'), 'wb').write(packed)
im = Image.open(os.path.join(out, 'atlas.png')); bb = im.getbbox()
im.crop((0, 0, 2048, (bb[3] + 7) // 8 * 8)).save(os.path.join(out, 'atlas-crop.png'), optimize=True)
print('quads', [len(l) for l in lists], 'raw', len(raw), 'deflated', len(packed), 'atlas rows', (bb[3] + 7) // 8 * 8)
