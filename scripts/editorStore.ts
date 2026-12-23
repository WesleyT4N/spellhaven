// A stand-in for the script editor's shared store, for opening the built page outside claude.ai (tests/editorBrowser.ts, the
// explainer videos): it hands over every entry of the script once, and notes what the page writes in `window.writes`.
import { editorDocs } from '../src/dev/scriptSync';

/** The page's `window.claude`, as a script to run before it loads. (Written as text: a function handed over by tsx would carry helpers the page does not have.) */
export const editorStore = (script: Parameters<typeof editorDocs>[0]): string => `(() => {
  const held = ${JSON.stringify(Object.fromEntries(editorDocs(script).map(d => [d.id, d.data])))};
  window.writes = [];
  window.claude = { use: name => Promise.resolve(name !== 'db' ? null : {
    collection: () => ({ limit: () => ({ onSnapshot: next => {
      const changes = Object.keys(held).map(id => ({ type: 'added', doc: { id, exists: true, data: () => held[id], metadata: { fromCache: false } } }));
      setTimeout(() => next({ docChanges: () => changes, metadata: { fromCache: false } }), 20);
      return () => undefined;
    } }) }),
    doc: path => ({ update: data => { window.writes.push([path, data]); return Promise.resolve(); } }),
  }) };
})()`;
