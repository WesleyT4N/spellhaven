// Text packed small enough to copy out of one page and paste into another: how a moment (moments.ts) and a
// recording (recording.ts) travel. A code is a mark that says what it holds, then the text gzipped, in base64.
// Pure: it runs in Node too.

async function squeeze(bytes: Uint8Array<ArrayBuffer>, way: 'pack' | 'unpack'): Promise<Uint8Array> {
  const stream = new Blob([bytes]).stream().pipeThrough(way === 'pack' ? new CompressionStream('gzip') : new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Text as one line of code behind its mark. */
export async function packed(mark: string, text: string): Promise<string> {
  let binary = '';
  for (const b of await squeeze(new TextEncoder().encode(text), 'pack')) binary += String.fromCharCode(b);
  return mark + btoa(binary);
}

/** The text a code with this mark holds. Null for another mark or a damaged code. Space around and inside it is ignored. */
export async function unpacked(mark: string, code: string): Promise<string | null> {
  const text = code.replace(/\s+/g, '');
  if (!text.startsWith(mark)) return null;
  try { return new TextDecoder().decode(await squeeze(Uint8Array.from(atob(text.slice(mark.length)), ch => ch.charCodeAt(0)), 'unpack')); } catch { return null; }
}
