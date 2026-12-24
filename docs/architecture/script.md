# The script

`script/script.json` holds the words of the story, the villagers' talk, the requests, the grimoire's hints, and the labels of the naming screen and the end-of-week page: one entry per id, each a list of lines. [SCRIPT.md](../SCRIPT.md) is the guide for whoever writes them: every family of entries, the room each has, and the editor page.

```mermaid
flowchart LR
  file["script/script.json"] --> reader["game/script.ts<br/>lines, line, maybe, fill, withTown"]
  reader --> tables["data/story.ts, villagers.ts,<br/>requests.ts, spells.ts"]
  tables --> rules["Rules: stepTalk, gossip.ts and story.ts<br/>fill in the town's name, the mage's and counts"]
  reader --> scenes["Scenes: naming screen, week page,<br/>toasts, the week button"]
  tables --> cat["dev/scriptCatalogue.ts<br/>scriptCatalogue, checkScript"]
  cat --> check["tests/script.ts<br/>npm run script:check"]
  file --> check
  file -- "npm run script:push" --> out[".scriptsync/<br/>documents and manifest.json"]
  out -- "sent by Claude with the artifact database tools" --> db["The editor page's database<br/>collection script: lines, game, the catalogue row"]
  db <--> page["Script editor page<br/>dist-editor/index.html, built from<br/>script/editor/index.html and dev/scriptPreview.ts"]
  db -- "listed by Claude to a file" --> listing["A listing"]
  listing -- "npm run script:pull" --> file
```

**Reading it.** `src/game/script.ts` imports the file. `lines(id)` gives every line of an entry and `line(id)` its first; both throw if the entry is missing, and `line` also if it is empty. `maybe(id)` gives the first line or nothing, for a hint that may be left empty. `fill(text, values)` puts values in place of the words in braces and leaves a word it has no value for as it is; `withTown` fills `{town}` alone, and `told(world, text)` in `story.ts` fills `{town}` and `{name}` (the mage's name) from the World.

**Who reads it.** The tables read their words as they load: `data/story.ts` (the cards, the speeches, each beat's goal, hint and touch line, the goals of `LESSONS`, `TOWN_NAMES`, `DEFAULT_MAGE`), `data/villagers.ts`, `data/requests.ts` (`worded`) and `data/spells.ts` (the hints). The rules then use the rows as before. `stepTalk` fills `{town}` and `{name}` into any line a villager says, `gossip.ts` into what they say over their heads, `story.ts` into a speech's pages, and `play.ts` `{name}` into a cutscene's lines; `story.ts` fills the count into the goal of `meet`. Scenes read their labels: `overlays/naming.ts` (`screen.mage.title`, `screen.name.*`), `overlays/weekSummary.ts` (`screen.week.*`, `week.won`, `week.lost`), `toasts.ts` (`toast.named`) and `play.ts` (`screen.week.open`, the button on a defense night's day summary). `storyView.ts` turns `[action]` in a beat's hint into the key set for it.

Not every word is in the script yet. The names of villagers, items, spells and runes, the bag's and the grimoire's descriptions, most toasts and the menus' labels are still written in the code.

**The catalogue and the check.** `src/dev/scriptCatalogue.ts` works out from the tables every entry the game reads, so a new villager, request, spell or beat brings its entries with it. A feature hands in its own (`script` in its tools, see [Features](features.md)). Each entry has a section and a group for the editor, a label, who says it, a note on when it shows, the most characters a line may have (`max`), the fewest and most lines (`min`, `most`) and the fill-in words it may use (`tokens`). `checkScript(script)` returns what is wrong as sentences: an entry missing or unknown, too few or too many lines, a line empty, with a space at either end or too long, a fill-in word the game does not fill there, a town's or mage's name too short or offered twice. `shownLength` counts `{town}` and `{name}` each as the longest name, 14 letters.

**The editor page and the sync.** The script editor (`script/editor/index.html`, built with its previews into `dist-editor/index.html`) is published as a claude.ai artifact page, [https://claude.ai/artifact/ADwgRXjStxjck944K94yEf](https://claude.ai/artifact/ADwgRXjStxjck944K94yEf). It keeps one document per entry in the page's own database, collection `script`, at `script/<entry id>`: `lines` (what the page shows and anyone may change), `game` (what the file held at the last push) and the entry's catalogue row with its `order`. An entry whose `lines` differ from its `game` is edited on the page and not in the game yet. `src/dev/scriptSync.ts` holds the rules, pure; `scripts/scriptsync.ts` reads and writes the files and never talks to the page, so Claude carries the documents both ways with its artifact database tools.

- `pull(script, held)` takes each page edit into the file, except when the file's own lines changed since the last push (somebody has to choose), when the game has no such entry, or when the lines would add a problem. Those stay on the page, each with the reason.
- `push(script, held)` gives the writes that bring the page up to the file. An entry with an edit on the page keeps it, and only its `game` and catalogue row move; every other entry shows the file's lines; documents for entries the game no longer has are removed. With no listing it writes a whole document per entry, for an empty page. `script:push` refuses a file with problems, writes each document to `.scriptsync/docs/<id>.json` and lists them in `.scriptsync/manifest.json`, at most fifty to a call, with the removals. `.scriptsync/` is not committed.
- `readListing` reads a listing of the collection, one JSON object a line with `id`, `data` and `version`, and skips anything else. `scriptText` writes the file the same way every time, so a pull changes only the lines it takes.

**The editor's previews.** Each group of entries on the editor page has a stage: a canvas that shows one entry as the game draws it, with the words the page holds now. `src/dev/scriptPreview.ts` draws it with the game's own screens on a 640 by 384 copy of the game's screen: `TalkOverlay`, `CutsceneOverlay` and `MemoryOverlay`, the quest tracker through `drawQuest` and `drawQuestText` (a goal) and `QuestLogOverlay` (its how-to line), `BoardOverlay`, `QuestLogOverlay` (a request), `GrimoireOverlay`, `NameOverlay` (both naming screens) and the naming toast, `DaySummaryOverlay` (for its week button) and `WeekSummaryOverlay`. Which screen an entry gets, with what world, is `sceneFor`; [SCRIPT.md](../SCRIPT.md) lists them. The worlds are built from `newGame` with sample hearts, requests and a tally, and are never stepped.

```mermaid
flowchart LR
  db["The editor page's database"] --> page["script/editor/index.html<br/>one stage a group"]
  page -- "set(id, lines) for every entry, again on each change;<br/>town(name)" --> prev["dev/scriptPreview.ts<br/>window.spellhavenPreview"]
  prev -- "writes the words into" --> copy["its own copy of the script and the tables built from it<br/>TOWN_NAMES, request rows, spell hints, beat rows, LESSONS"]
  page -- "stage(canvas).show(id, line, touch, quick)" --> stage["A stage<br/>sceneFor: a screen and a sample world"]
  copy --> stage
  back["script/editor/backdrop-town.png,<br/>backdrop-tower.png"] --> stage
  shots["npm run editor:shots<br/>scripts/editorshots.ts"] -- "from the dev build" --> back
  clock["One clock, 60 steps a second"] --> stage
  page -- "awake(on) as it scrolls in and out of sight" --> stage
```

- The page loads `scriptPreview.ts` as a module and waits for the `spellhaven-preview` event (or finds `window.spellhavenPreview` already there). The object has `set(id, lines)`, `town(name)`, `has(id)` and `stage(canvas)`; a stage has `show(id, { line, touch, quick })`, `replay()`, `awake(on)` and `close()`. If it never comes, after 20 seconds the page hides the stages and is the plain editor.
- `set` writes the lines into the bundle's own copy of `script/script.json`, the object `line()` reads, and into the rows the tables built from it as they loaded (`TOWN_NAMES`, a request's title, note and lines, a spell's hint, a beat's goal, hint and touch line, the goals of `LESSONS`). These are the page's copies; the game's never change.
- A scene is a list of parts, each an overlay or words drawn on the picture, played in turn with a pause of 40 steps between them, round and round. `quick` puts the words up at once (the page asks for it while a line is being typed, and always for someone who asked for reduced motion). A click on the canvas reaches the overlay as a tap, and keys typed with it focused as the game's menu input, so the naming screen can be typed in.
- One `requestAnimationFrame` clock steps every awake stage at the game's 60 steps a second and draws it at the canvas's size. The page puts a stage to sleep when it scrolls well out of sight (an `IntersectionObserver`); a sleeping stage sets its canvas to nothing and is not stepped. The clock stops while no stage is awake or the page is hidden.
- A scene may show one piece of the game's screen instead of all of it (`crop`): a talk is the talk box alone, with nothing behind it, and `show` hands the page the picture's shape so the canvas is sized to it.
- Only the UI kit, the fonts, the story marker and the villagers' idle frames are bundled, inked by `ink.json` as the game inks them. No audio, no world art: the world is one of two still pictures, `script/editor/backdrop-town.png` and `backdrop-tower.png`, a screen's worth of the town square and of the tower room cut from the dev build's area pictures by `scripts/editorshots.ts`. They are stand-ins for the live world and are taken again when the town's or the tower's art changes. They are not under `assets/`, so the game never ships them.
- The page itself wears the game's UI: its CSS draws the UI kit's panel and button sprites as border images, sets its words in the game's fonts and lays the town's grass strip under everything, and the build inlines those files too (see [SCRIPT.md](../SCRIPT.md)).
- `npm run build:editor` packs the page and all of this into `dist-editor/index.html`, which is what is published to the editor's artifact page ([Build and publish](build.md)). The published page has been checked only through `tests/editorBrowser.ts`, with a stand-in for its database.
