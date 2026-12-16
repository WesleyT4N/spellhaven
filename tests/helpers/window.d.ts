// The browser tests, scripts/drive.ts and scripts/perf.ts drive the dev build, where the dev hooks are on `window`
// (src/dev/hook.ts puts `spellhaven` there, src/dev/lab/index.ts `spellhavenLab`). This tells the type checker so,
// for the code under tests/ and scripts/ that runs inside the page.
import type { DevHook } from '../../src/dev/hook';
import type { LabHook } from '../../src/dev/lab';
import type { PerfProbe } from '../../scripts/perf';

declare global {
  interface Window {
    spellhaven: DevHook;
    spellhavenLab: LabHook;
    /** tests/editorBrowser.ts: what the script editor page wrote to the store the test hands it. */
    writes?: unknown[];
    /** scripts/perf.ts: its frame timer and canvas call counts. */
    __perf?: PerfProbe;
  }
}
