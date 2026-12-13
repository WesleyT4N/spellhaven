// Text kept between visits, in the browser's local storage. It knows nothing about the game: the game hands it
// a name and some text. Where the browser gives a page no storage (some embedded pages, private windows, Node),
// the text is kept in memory instead and lasts only until the page closes; `storageKept()` says which.

const memory = new Map<string, string>();
let store: Storage | null | undefined;

function local(): Storage | null {
  if (store !== undefined) return store;
  store = null;
  try {
    const s = globalThis.localStorage;
    const probe = '__spellhaven_probe__';
    s.setItem(probe, '1');
    s.removeItem(probe);
    store = s;
  } catch { /* no storage here */ }
  return store;
}

/** Whether text written here will still be there on the next visit. */
export const storageKept = (): boolean => local() !== null;

export function readText(name: string): string | null {
  try { const s = local(); if (s) return s.getItem(name); } catch { /* fall through to memory */ }
  return memory.get(name) ?? null;
}

/** Keep text under a name. Returns false if it could only be kept in memory. */
export function writeText(name: string, text: string): boolean {
  try { const s = local(); if (s) { s.setItem(name, text); return true; } } catch { /* full or blocked */ }
  memory.set(name, text);
  return false;
}

export function removeText(name: string): void {
  memory.delete(name);
  try { local()?.removeItem(name); } catch { /* nothing to remove */ }
}
