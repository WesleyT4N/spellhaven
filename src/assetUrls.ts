// Every image, font, sound and model file under assets/, handed to the asset registry (src/engine/assets.ts). A build
// packs the pictures and the short sounds (scripts/assetPacks.ts) and serves the rest as files beside the page, or as
// data URLs in the one-file build; the dev server serves every file on its own. The JSON metadata beside them (frame
// layouts, the UI kit's sizes) is small and is bundled with the code as data.
import { pictures, sounds, urls } from 'virtual:asset-files';
import { registerAssets, registerAssetData, registerPacks } from './engine/assets';

registerAssets(urls);
registerPacks(pictures, sounds);
registerAssetData(import.meta.glob('../assets/**/*.json', { import: 'default', eager: true }));
