// Every image, font and sound file under assets/, handed to the asset registry (src/engine/assets.ts). Vite resolves the
// URLs at build time (data URLs inside the one-file web page). The JSON metadata beside them (frame layouts,
// the UI kit's sizes) is small and is bundled with the code as data.
import { registerAssets, registerAssetData } from './engine/assets';

registerAssets(import.meta.glob<string>('../assets/**/*.{png,ttf,mp3,glb}', { query: '?url', import: 'default', eager: true }));
registerAssetData(import.meta.glob('../assets/**/*.json', { import: 'default', eager: true }));
