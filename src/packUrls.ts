// Every file under packs/, handed to the asset registry (src/engine/assets.ts, `registerPacks`): other looks and sounds for
// the game that stand in for those of assets/ while they are worn. Dev build only: the player build swaps this module for
// noPacks.ts (vite.config.ts), so none of these files ship in it. The 3D figures and the pixel characters are
// fetched when a pack that has them is first worn, each pack's in one file (vite.config.ts): a claude.ai page holds 512 files at most.
import { registerPacks } from './engine/assets';

registerPacks({
  urls: import.meta.glob<string>(['../packs/**/*.{png,mp3}', '!../packs/pixel/**', '../packs/*/models/*.glb'], { query: '?url', import: 'default', eager: true }),
  late: import.meta.glob<string>(['../packs/*/figures/**/*.glb', '../packs/pixel/**/*.png'], { query: '?url', import: 'default' }),
  data: import.meta.glob('../packs/**/*.json', { import: 'default', eager: true }),
});
