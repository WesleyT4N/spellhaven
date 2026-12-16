// Squeezes every PNG the build ships, without changing a pixel. The files under assets/ stay as they were made (a
// PixelLab picture keeps its content credentials there); the build's copies are recompressed by oxipng (through
// @napi-rs/image) with their metadata left out, which makes the game's pictures about a third of their size. It takes
// a few seconds for all of them, so it runs on every build and a new picture needs nothing done to it.
//
// A build that writes asset files beside the page has each PNG as a file of the bundle; a build that packs them into
// the page (`--mode onefile`) has them as data URLs in the code. Both are squeezed.
import { losslessCompressPngSync } from '@napi-rs/image';
import type { Plugin } from 'vite';

/** The squeezed PNG, or the original if squeezing did not make it smaller. */
export function squeeze(png: Uint8Array): Uint8Array {
  const out = losslessCompressPngSync(Buffer.from(png.buffer, png.byteOffset, png.byteLength), { strip: true });
  return out.length < png.length ? out : png;
}

const DATA_URL = /data:image\/png;base64,([A-Za-z0-9+/=]+)/g;

export function squeezePng(): Plugin {
  return {
    name: 'spellhaven-squeeze-png',
    apply: 'build',
    renderChunk(code) {
      if (!code.includes('data:image/png;base64,')) return null;
      return { code: code.replace(DATA_URL, (_, b64: string) => `data:image/png;base64,${Buffer.from(squeeze(Buffer.from(b64, 'base64'))).toString('base64')}`), map: null };
    },
    generateBundle(_, bundle) {
      for (const file of Object.values(bundle)) {
        if (file.type !== 'asset' || !file.fileName.endsWith('.png') || typeof file.source === 'string') continue;
        file.source = squeeze(file.source);
      }
    },
  };
}
