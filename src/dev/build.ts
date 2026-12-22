// Which build this is: the commit it was made from, with "-dirty" if the checkout had changes not committed
// (vite.config.ts puts it in). A recording carries it, because it replays exactly only on the rules that made it.
declare const __BUILD__: string | undefined;

export const BUILD: string = typeof __BUILD__ === 'undefined' ? 'unknown' : __BUILD__;
