# Spellhaven

A cozy wizard life sim on the same stack as Spell VS Steel: TypeScript, plain Canvas 2D, Three.js for the 3D stage, Vite (a page with its asset files beside it, or one file for the release's web page). Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) before changing code: it is the map, and links a page for each system under `docs/architecture/`. Read the pages of the systems you touch.

## Keep the docs current

The docs are maintained, not written once. Every PR that changes what they describe updates them in the same PR. Before opening a PR, check this table against your diff.

| If the PR | Update |
| --- | --- |
| Adds, moves, renames or deletes a file or folder under `src/`, `scripts/` or `tests/` | Its row in `docs/architecture/folders.md`, and the diagrams in the Overview of `docs/ARCHITECTURE.md` if a folder or a system comes or goes |
| Adds a feature folder under `src/features/`, or changes what the lists there take | `docs/architecture/features.md` |
| Adds a system (requests, runes, saves, sound, a new scene and so on) | A new page in `docs/architecture/` with a diagram, a link to it under Pages in `docs/ARCHITECTURE.md`, and remove it from `not-here-yet.md` |
| Changes how a system works (data flow, state machine, draw order, the loop, input, collision) | That system's page and its diagram |
| Adds, replaces or removes anything under `assets/` or `art-src/`, or changes a placeholder's status | The table in `docs/ASSETS.md` (and the PixelLab ids list for new PixelLab art) |
| Adds a prop, furniture or building sprite | Its entry in `assets/props/shapes.json` (and a hand-made model in `art-src/models/models.ts` if its shape is `model`), then `npm run models` to write its model file to `assets/models/` if it is a `model` or `box`; see "The asset pipeline" in `docs/ASSETS.md` |
| Adds or changes a character's or monster's sprites | Its row in `art-src/faces.json`, then `npm run faces`, which builds the sheets with one steady face and checks every frame; see "Steady faces" in `docs/ASSETS.md` |
| Changes a model or a box (`art-src/models/`, a box entry in `shapes.json`, a box sprite's size or foot point) | `npm run models`, and commit the changed files in `assets/models/` |
| Changes an npm script, the build, or CI | `docs/architecture/build.md` or `testing.md`, and the command table in `README.md` |
| Adds or changes a test file | The test table in `docs/architecture/testing.md` |
| Adds something new to play: a feature, a system, an area, a monster | A snapshot recipe that opens in it (see "Every new feature can be tried at once" below) |
| Adds or changes a snapshot recipe (`RECIPES` in `src/dev/snapshots.ts`, or a feature's `recipes`) | The recipe table in `docs/architecture/playtest-tools.md` |
| Changes controls | `docs/architecture/input.md` and the "Run it" paragraph in `README.md` |
| Adds or changes a line of the script (dialogue, story text, goals, hints) | `script/script.json`, the entry's row in `src/dev/scriptCatalogue.ts`, and `docs/SCRIPT.md` if it is a new family of entries |
| Changes a page of `docs/architecture/` that an explainer video was filmed from | Run `npm run explain`: it names each video whose pages changed. If the change makes the video wrong or leaves out something it should show, change its scenes, film it again and republish it; if the video still holds, `npm run explain -- <section> --seen`. Commit `scripts/explain/filmed.json` either way. A new tab in the architecture doc gets a video of its own. See `docs/architecture/explainers.md` |
| Changes the script editor page (`script/editor/`) or its previews (`src/dev/scriptPreview.ts`, or a screen they draw) | `docs/SCRIPT.md` (and `docs/architecture/script.md` if how the previews work changed); then rebuild with `npm run build:editor` and republish `dist-editor/index.html` to the editor's page |

Also:

- `tests/docs.ts` checks what a machine can: every link and anchor in the docs leads somewhere, every page is on the map, and every file under `src/`, `scripts/` and `tests/` has its place in the tables.
- Describe what the code does now. Plans and history belong in the design doc and PR descriptions.
- Say plainly when something is a stand-in or placeholder, as the docs already do.
- Diagrams are Mermaid in fenced blocks, so GitHub draws them. Quote node labels.
- **The shareable architecture doc.** [Spellhaven: Architecture](https://claude.ai/artifact/Rx8xwUH1ZccPYYdoNU7kRB) is a Claude Doc that retells `docs/ARCHITECTURE.md` and its pages for reading, mostly as diagrams. Any PR that changes them also updates the matching part of that doc in the same PR, and moves the commit and date in its "About this doc" section. The repo files stay the source of truth. If you cannot reach the doc, say so in the PR description so someone else updates it.
- A PR that changes none of the above needs no doc edit. Say "Docs: no change needed" in the PR description so the check is visible.

## Published pages

These are standing rules from Wes, the repo owner, for the claude.ai artifact pages Claude publishes for this project. Two canonical pages are long-lived and always built from `main`:

| Page | Build | What it is |
| --- | --- | --- |
| [Spellhaven: main build](https://claude.ai/artifact/JdVP7gW3YBLvd9Wtnt3VNk) | `npm run build:prod`, folder `dist-prod/` (`index.html` and its files) | The production build, with the dev tools off. |
| [Spellhaven: dev build](https://claude.ai/artifact/QvJ2FfYJAa4Nvq7wJpLzrD) | `npm run build`, folder `dist/` (`index.html` and its files) | The dev build, with the dev tools: F2 for the asset lab, the `` ` `` key for the hitbox view. Adding `#lab` to its link opens it straight in the asset lab. |

- After every PR that merges to `main` and changes the game (anything the builds pack: `src/`, `assets/`, `script/script.json`, the build itself), the thread that merged it republishes both pages from the new `main`. Check out the merged `main` and run `npm run build` and `npm run build:prod`. For each build, work in a copy of its folder outside the repo, leaving out `artifact.html`: in its `index.html`, remove `, viewport-fit=cover` from the viewport meta (the Claude iOS app draws such a page under its top bar), and add a `<meta name="claude:search" content="...">` line right after `<title>`, keeping the wording the published page already has. Publish the copy's files to the same page with `publish_files`, each at its path in the folder (`index.html`, `assets/...`), labelled with the `main` commit. A build is about 16 files, so one call sends them (a call takes at most 256). File names carry a hash of what they hold: `list_files` shows what the page already has, so send only the files it lacks and remove the ones the new build no longer has. Always republish to the existing link, never to a new page. A docs-only PR needs no republish. If Claude cannot reach the pages, say so in the PR description.
- A gameplay PR gets its own playable preview page built from its branch. The preview is a dev build that opens inside the change, not on the title screen: the PR adds a recipe to `RECIPES` in `src/dev/snapshots.ts` that puts the mage where the change shows (or picks an existing one), builds the preview with `PREVIEW_SNAPSHOT=<id> npm run build`, and says in the PR description which snapshot the page opens in. Once the PR is merged, or closed without merging, move its preview page to the old previews folder (below); the canonical builds take its place. A preview shared by several PRs of one thread moves when the last of them merges.
- Temporary pages (one-off proposal, option and comparison pages) move to the same folder once their decision is made and acted on.
- The old previews folder is [Spellhaven old previews](https://claude.ai/artifacts?folder=ee6ab630-f9aa-444a-ba20-1e5b524990b2), id `ee6ab630-f9aa-444a-ba20-1e5b524990b2`. File a page there with the claude-artifacts `move_to_folder` tool. Do not delete it: Wes clears the folder out himself from time to time. A moved page keeps its link and still opens. If Claude cannot move a page, say so in the thread, with the page's link.
- The long-lived pages stay where they are, never deleted and never moved to that folder: the two builds above, the script editor page, the [explainer videos](https://claude.ai/artifact/Ubuv6msuTFqPUdKZetmKo6), the design doc, the MVP plan and the architecture doc. When unsure whether a page is temporary, leave it and ask.

## Every new feature can be tried at once

Wes, 2026-12-22: "I want to be able to quickly play test and iterate on every new game feature we add." So every PR that adds or changes something to play ships, in the same PR, a quick way to play it in the dev build:

- **A save state in the Jump to menu.** Add a recipe (`RECIPES` in `src/dev/snapshots.ts`, or `recipes` in the feature's dev tools) that stands the mage right where the new thing shows, with all he needs in his bag, runes and mana, so nothing has to be played first. A feature with stages (a first look, half way, finished, a fight) gets one for each stage worth trying alone. If the dev script cannot set the state up, add a command that does.
- **Its place in the menu.** Give the recipe the `topic` it belongs to. A new part of the game gets a topic of its own at the head of `src/dev/topics.ts`, naming its docs page, so the newest thing is first in the menu.
- **Its link.** Say in the PR description which entry of Jump to opens it. When the PR is merged and the dev build page is republished, give Wes the link that opens straight in it: the page's address with `#snapshot-<id>` at its end.

`tests/snapshots.ts` fails when a docs page about something to play, a feature folder, an area or a kind of monster has no snapshot. It cannot see a new part of an old feature, so check that yourself.

## Code rules the docs rely on

- The compiler and the lint are the code's reviewers, so their rules are never worked around. `npm run lint` bans `any` (and anything done with an `any` value), type assertions (`as`, but `as const` is fine), non-null assertions (`!`), a switch over a union that leaves out a case, and every comment that turns a check off (`@ts-ignore`, `@ts-expect-error`, `eslint-disable`). `tsconfig.json` adds `noUncheckedIndexedAccess`, so a value read by index may be missing and the code must say what then. Both cover every TypeScript file in the repo, and new code meets them as it is written. Instead of `!`, use `must(value, 'what it is')` from `src/must.ts`, which checks the claim and throws naming it. Instead of `as`, check the value with a type guard where it comes in (the shared ones are in `src/guards.ts`). In an index loop, read the item once and skip it if it is missing. See "Strict types and the lint" in `docs/architecture/testing.md`.
- `src/game/` is pure rules: no drawing, no DOM, no imports from `src/engine/`, `src/scenes/` or `src/dev/`. It must run in Node, and new rules get a test in `tests/`. A core rule (movement, collision, HP, anything every system leans on) also gets a property in `tests/properties.ts`.
- A new part of the game that brings its own monsters, areas, events, effects or sounds goes in a folder of its own, `src/features/<name>/`, and joins the game through the lists in `src/features/`, as the mine does. Do not spread it over the shared files. See `docs/architecture/features.md`.
- Everything that changes during play lives in the `World` as plain JSON-safe data and changes only inside `stepWorld`. Rules use `rand(world.rng)`, never `Math.random` or the clock.
- Check behaviour yourself before calling it done: `npm run sim` for the rules, `npm run drive` for the real build with screenshots (see `docs/architecture/verification-tools.md`). For a change that should leave the game alone, `npm run same` proves that it does.
- `src/engine/` never imports from `src/game/` or `src/scenes/`.
- Art is files under `assets/`, read through `src/engine/assets.ts`. Never write art into the code.
- The script (what villagers say, story cards, goals, request text, hints, and the labels of the story's screens) lives in `script/script.json` and is read through `src/game/script.ts`. Never write such a line as a string in code. Names of things and the menus' labels are still in the code; new dialogue or story text never is.
- Distinct character actions (walk, cast, dodge, hurt, attack and so on) each have their own sprite animation. Reuse a clip only where it makes sense, such as two things that are really the same motion; do not stand one action in for a different one.
- A sprite also shows its state with its own animation where it can: a monster that can be hurt, is dazed, is tucked away or is charging looks different from one that is not. An overlay (a glow, stars, a mark) may add to that but does not replace it, and nothing signals a state by flickering or blinking.
- UI design (Wes, 2026-12-18): every screen uses icons and numbers wherever they say it as well as words, and text only for what is best said in text (names, titles, what a villager says, the story's goals). No subtitles, and no written key or tap hints: a button does the job (an X to close, a marker to follow), with its key on a keycap at its corner for keyboard players. The quest log (`src/scenes/overlays/requests.ts`) is the pattern.
- Every attack and every animation that shows something happening makes a sound: a new one ships with its own sound in the same PR (a row in `assets/audio/sounds.json`, chosen in `src/scenes/sound.ts`).

## Checks

```sh
npm run typecheck
npm run lint
npm test
npm run script:check
npm run build
npm run build:editor
npm run test:e2e   # after both builds
```
