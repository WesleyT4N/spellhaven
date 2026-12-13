// The one save slot: the World's save text (game/save.ts) kept in the browser (engine/storage.ts). The game
// saves each morning and whenever the player leaves: the pause menu's button, or the page being hidden or closed.
import { readText, removeText, storageKept, writeText } from '../engine/storage';
import { loadSave, saveText } from '../game/save';
import type { World } from '../game/world';

const SLOT = 'spellhaven.save';

/** Write the save. Returns false if it will not outlast the page (see engine/storage.ts). */
export const saveGame = (world: World): boolean => writeText(SLOT, saveText(world));
/** The saved World, or null if there is none this build can read. */
export const loadGame = (): World | null => { const text = readText(SLOT); return text === null ? null : loadSave(text); };
export const clearSave = (): void => removeText(SLOT);
export const savesKept = storageKept;
