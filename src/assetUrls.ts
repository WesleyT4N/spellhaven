// Every image, font and sound file under assets/, handed to the asset registry (src/engine/assets.ts). Vite resolves the
// URLs at build time (files beside the page, or data URLs in the one-file build). The JSON metadata beside them (frame layouts,
// the UI kit's sizes) is small and is bundled with the code as data.
import { registerAssets, registerAssetData } from './engine/assets';

registerAssets(import.meta.glob<string>('../assets/**/*.{png,ttf,mp3,glb}', { query: '?url', import: 'default', eager: true }));
registerAssetData(import.meta.glob('../assets/**/*.json', { import: 'default', eager: true }));
