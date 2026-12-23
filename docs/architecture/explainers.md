# Explainer videos

A video of about a minute for a section of the [shareable architecture doc](https://claude.ai/artifact/Rx8xwUH1ZccPYYdoNU7kRB), filmed from the real game. A narrator says what the system does while the built game plays it, and the labels on top read their words and numbers from the running `World`. Every tab of the doc has one, at its top. `npm run explain` lists them.

```mermaid
flowchart LR
  scenes["A section's scenes<br/>scripts/explain/sections/"] --> film["npm run explain -- section<br/>scripts/explain.ts"]
  words["Words and their times<br/>scripts/explain/voice/"] --> film
  voice["The recordings<br/>not in the repo"] --> film
  game["The dev build, dist/<br/>one browser a scene, clock stopped"] -- "a picture a frame,<br/>the sounds it asked for" --> film
  film --> out["films/<br/>mp4, captions, poster"]
  lab["The asset lab, the script editor,<br/>picture files<br/>scripts/explain/screens.ts"] -- "pictures taken<br/>before a scene" --> film
  out --> page["The videos' page"] --> doc["The section's tab<br/>of the architecture doc"]
  pages["docs/architecture/<br/>the pages it explains"] -- "a print of each,<br/>filmed.json" --> stale["npm run explain<br/>says which may be out of date"]
```

## Keeping them true

`npm run explain` lists the videos. Each names the pages of `docs/architecture/` it explains, and `scripts/explain/filmed.json` holds a print of what those pages said when it was filmed. When one has changed since, the list says `MAY BE OUT OF DATE` and which page. Then read the change beside the video's scenes:

- The video still holds: `npm run explain -- <section> --seen` takes new prints and films nothing.
- It is wrong, or lacks something the section now has: change its scenes, record the lines that changed, and film it again.

Labels need no edit when only a number or a list changed. The list of systems in `stepWorld`, for one, is read from `src/game/world.ts`, so filming again is enough.

A new tab in the doc gets a video of its own, in the PR that adds its page.

## Filming one

1. `npm run build` (and `npm run build:editor` for a section that shows the script editor), then `npm run explain -- <section> --stills 1,4.5 --scene 3` saves those seconds of a scene as pictures in `films/`, in a few seconds. Get every scene right this way first.
2. `npm run explain -- <section>` films the whole of it, in about five minutes on four cores without a graphics card: `films/<section>.mp4`, `.vtt` (the captions) and `.jpg` (the poster). It needs ffmpeg. `films/` is not committed.
3. Publish the three files and `films/index.html` to the [videos' page](https://claude.ai/artifact/Ubuv6msuTFqPUdKZetmKo6) at the same names. The doc shows that page's part live, so its tab needs no edit. The page holds at most 256 MB, which is why the script keeps a film's picture under 1.3 Mbit a second (about 10 MB a minute). A call takes at most 64 MB, so send about five videos at a time. A new video's tab needs one line under its heading: a link alone in its paragraph, to the page's address with `?live=1#<section>` at its end. (Safari, iPhones, iPads and exports show only the link.)

A scene (`Scene` in `scripts/explain/section.ts`) is one line of narration with its footage: `setup` is a [dev script](verification-tools.md) that puts the game where the scene opens, `play` moves the game on for each frame of film at any speed and with any keys, and `draw` draws the frame through a `Shot`: the game's picture, then labels, rings, keys and arrows over it. `at('word')` is when the narrator says a word, so what is shown lands on what is said. Scenes use the game's own clock and seed, so the same scene films the same way every time.

Most scenes are written with `scene()` in `scripts/explain/cuts.ts` instead of by hand: a list of cuts, each with the word it comes on, the place it opens in, the keys pressed there, the speed and where the camera looks, and then `over`, which draws the labels. The file also has what those scenes share: spells as key presses, monsters stood near the mage, a raid day whose cutscene is already over, sheets of paper and notes that come and go with the narrator's words. `scripts/explain/duel.ts` plays the mage queen's fight ahead of time with the duel's own test player and hands a scene its presses.

A scene that shows something other than the game names those pictures under `screens`: an entry of the asset lab, the script editor with a line being typed, or a file. `scripts/explain/screens.ts` takes them from the built pages just before the scene is filmed. The editor gets a stand-in for its shared store (`scripts/editorStore.ts`), so nothing is read from or written to the real one.

Two traps: `npx tsc -p .` does not cover `scripts/`, so check scenes with `npm run typecheck`; and weather or an omen set on the same step as `day N` is lost, so put a `wait` between them.

A new section is a file in `scripts/explain/sections/`, added to the list in its `index.ts`, with its recordings and their words.

## The narration

The lines are recorded with ElevenLabs. `scripts/explain/voice/<section>.json` says which voice and model, and has each line's text, length and the time of every word. A section is read in one go, so it sounds like one take, and then cut into its lines. The recordings, `<section>-<line>.mp3`, stay out of the repo, in the project's shared files (`/mnt/project-files/explainers/voice/`, or `--voice <folder>`). `npm run explain -- <section> --say` lists the lines and marks each whose text no longer matches its recording; the film script refuses to film until it is recorded again.

Under the narrator are the sounds the game itself asked for in the footage, quieter than in play, and the town's music.
