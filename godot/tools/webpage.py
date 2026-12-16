"""Get Godot's web export ready to publish as a claude.ai page (run after `--export-release Web`).

A page's files may be at most 32 MiB each, and only some kinds are served: the engine's .wasm is about 40 MiB and
the game's .pck is not a served kind. So both are stored gzipped and base64-encoded as text (index.wasm.txt,
index.pck.txt), and a small script in the head answers the engine's fetch of index.wasm and index.pck with the
unpacked bytes.

Usage: python3 godot/tools/webpage.py dist-godot/web
"""
import base64
import gzip
import os
import sys

SEARCH = ("An experimental port of Spellhaven's town to the Godot engine: a little wizard walks and dashes around a "
          "cozy village square drawn in an HD-2D style, pixel-art sprites standing among lit 3D buildings with ink "
          "outlines. A frame timer and an auto dash switch help compare it with the web version.")

PATCH = """<script>
{
  const real = window.fetch.bind(window);
  const unpack = async (name, init) => {
    const text = await (await real(name + '.txt', init)).text();
    const bin = atob(text.trim()), bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  };
  window.fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input.url;
    const m = /(index\\.(wasm|pck))(\\?|$)/.exec(url);
    if (!m) return real(input, init);
    const body = await unpack(url.slice(0, m.index) + m[1], init);
    const type = m[2] === 'wasm' ? 'application/wasm' : 'application/octet-stream';
    return new Response(body, { status: 200, headers: { 'Content-Type': type, 'Content-Length': String(body.byteLength) } });
  };
}
</script>
"""


def pack(path: str) -> None:
    with open(path, 'rb') as f:
        data = f.read()
    with open(path + '.txt', 'w') as f:
        f.write(base64.b64encode(gzip.compress(data, compresslevel=9)).decode('ascii'))
    os.remove(path)
    print(os.path.basename(path) + '.txt', os.path.getsize(path + '.txt') // 1024, 'KB')


def main(folder: str) -> None:
    pack(os.path.join(folder, 'index.wasm'))
    pack(os.path.join(folder, 'index.pck'))
    html_path = os.path.join(folder, 'index.html')
    with open(html_path, encoding='utf-8') as f:
        html = f.read()
    html = html.replace(', viewport-fit=cover', '')
    if 'claude:search' not in html:
        html = html.replace('</title>', '</title>\n\t\t<meta name="claude:search" content="' + SEARCH + '">', 1)
    if 'DecompressionStream' not in html:
        html = html.replace('<head>', '<head>\n' + PATCH, 1)
    with open(html_path, 'w', encoding='utf-8') as f:
        f.write(html)


if __name__ == '__main__':
    main(sys.argv[1])
