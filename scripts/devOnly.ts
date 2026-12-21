// Vite plugin: keeps the dev tools (src/dev/, src/features/tools.ts and each feature's dev.ts) out of the player build.
// Their modules are marked as doing nothing by being loaded, so a build whose dev tools are off (src/flags.ts) drops
// every one that main.ts does not call. A player build that still holds any of their code fails and names the files.
//
// One line is let through: the switches main.ts reads each frame (`dev` in src/dev/hook.ts), which are off and stay off.
import type { Plugin } from 'vite';

const SWITCHES = { file: '/src/dev/hook.ts', length: 200 };
const DEV = /\/src\/(?:dev\/|features\/tools\.ts|features\/[^/]+\/dev(?:\.ts|\/))/;

export function devOnly(player: boolean): Plugin {
  return {
    name: 'dev-only',
    transform: (_code, id) => (DEV.test(id) ? { moduleSideEffects: false } : null),
    generateBundle(_options, bundle) {
      if (!player) return;
      const held = Object.values(bundle).flatMap(part => part.type !== 'chunk' ? [] : Object.entries(part.modules)
        .filter(([id, m]) => DEV.test(id) && m.renderedLength > (id.endsWith(SWITCHES.file) ? SWITCHES.length : 0))
        .map(([id, m]) => `${id} (${m.renderedLength} characters)`));
      if (held.length) this.error(`dev tools in the player build: ${held.join(', ')}`);
    },
  };
}
