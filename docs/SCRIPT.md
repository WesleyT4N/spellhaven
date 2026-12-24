# The script

The script is the game's words: the story cards, what the villagers say, the goals the quest tracker shows, the request notes, the grimoire's hints, and the labels of the naming screen and the end-of-week page. It lives in one file, `script/script.json`. Nothing in the code repeats it, so a line changed there is the line the player reads.

Not every word is in the script yet. The names of villagers, items, spells and runes, the bag's and the grimoire's descriptions, most of the short lines that pop up at the top of the screen, and the menus' labels are still written in the code.

The file is a list of entries. Each entry has an id and a list of lines:

```json
"villager.maren.hello": [
  "So you're the new mage! I'm Maren. I run the inn, and most days the rest of the town as well. Welcome, welcome."
],
```

Some entries are one line. Some are several: the pages of a speech, or the lines a villager says in turn. A few may be left empty (`[]`).

## Three ways to change a line

1. **On the script editor page**, [https://claude.ai/artifact/ADwgRXjStxjck944K94yEf](https://claude.ai/artifact/ADwgRXjStxjck944K94yEf). One card per entry, with a text box per line, a bar showing how much of the line's room is used, and a flag on anything that would not fit. The filters show All, Not in the game yet, or Problems; the search box finds a word or a name. The page saves as you type, for everyone who has it open. "Copy as script.json" copies the whole script in the file's layout. Each group of entries has a picture of the game showing the line you are on (below).
2. **By hand**, in `script/script.json`.
3. **By asking Claude** to change it.

All three end in the same file. An edit on the page reaches the game only when Claude syncs it into the file (below).

The page wears the game's own UI. Its panels and buttons are the UI kit's 9-slice sprites, drawn as CSS border images at whole multiples so every pixel stays square: `panel_parchment` for the entries and the contents, `panel_note` for the text boxes and notices, `panel_wood` for each part's sign and the frame round the picture of the game, `button_primary` and `button_secondary` for the buttons, and `keycap` for the fill-in words an entry may use, listed under it. Under each is the plain colour of that sprite's middle, so the page still reads if a picture fails to load. The words are in the game's fonts from `assets/ui/fonts/`: Pixelify Sans (SemiBold for headings, Medium for the rest) and Silkscreen for the small labels; no font comes from the web. The ground is the town's grass (`assets/tiles/grass-fill.png`), dimmed for a dark colour scheme. The entry on the picture wears the story's goal marker (`assets/ui/story/marker.png`), and a flag on a card's corner marks an entry the game does not have yet (yellow) or one with a problem (red). `npm run build:editor` inlines all of these into the built page.

## Seeing a line in the game

On the editor page each group of entries has one picture of the game, with a caption saying which entry it shows. The picture is drawn by the game's own screens (the talk box, the story card, the quest tracker, the board and so on) with the words the page holds right now, not the ones in the file. So a line that fits in the picture fits in the game, wraps where the game wraps it and takes as many pages.

- **Working on a line shows it.** Click into a line or type in it and the picture shows that line at once, with no typing out or fading in.
- **"Show in the game"** on an entry plays it from the start as the game does: the words type out, a card's lines fade in one after another.
- **Clicking the picture goes on** the way a player would: it finishes the typing, turns a page, closes a screen. With the picture focused, Enter does the same, and the arrow keys move as they do in the game's menus. After a screen closes the picture waits a moment, then goes on to the next line or plays the same one again.
- **"Play again"** under the picture starts what it shows over.
- **"Town name in the pictures"**, above the first group, sets what `{town}` becomes. Left empty, it is the first name in `names.town` as the page holds it now. `{name}` in the pictures is always `names.mage` as the page holds it now.

What each kind of entry shows:

| Entry | The picture |
| --- | --- |
| `card.*` | The line in the cutscenes' frame, over the town for the opening and the looks at the east gate and over the tower room for the rest. The picture behind stands still, as a stand-in: in the game the camera has a shot of its own for each line |
| `story.*` | The talk box alone, with the villager who says the speech, starting on the page you are on |
| `siege.gathers`, `siege.breaks` | The line in the cutscenes' frame over the town, as for `card.*`, a stand-in. In the game it is said over a look in on the town |
| `supper.first.*`, `supper.opens`, `supper.closes`, `supper.chat.*`, `supper.asks` | A villager's line in the talk box, with whoever says it, and the story's own lines in the cutscenes' frame over the town. In the game they are said at the table on the square |
| `supper.end.*` | The last page itself, with a new game's numbers |
| `memory.*`, `queen.asks` | Her line in the talk box with her portrait and what she is called, over the tower room, as it types out. She is not in the picture |
| `growth.*` | A line for the top of the screen is shown there, over the town; the words of the two menus on the menu itself, with the home or traveller they are about picked; what a traveller says as a line at the top, a stand-in for the box over their head |
| `villager.<id>.*` | The talk box alone, with that villager. For `day`, the line you are on, then the next ones in turn. A `wet`, `muddy`, `saw` or `takes` line is said in the game over their head instead, on a small paper box |
| `news.*`, `gossip.*` | The talk box alone, with the villager who says it. A `gossip` line is said in the game over their head instead |
| `asked.<id>.*` | As for a request asked in talk: the quest log for the title and note, the talk box for the rest |
| `beat.<id>.goal`, `.ask`, `.told` | The quest tracker under the clock, over the town |
| `beat.<id>.hint` | The quest log with the goal picked and its how-to under it. "As on a phone" shows the touch line in place of the hint |
| `beat.<id>.touch` | The same, always as on a phone |
| `names.mage`, `screen.mage.*` | The mage's naming screen, with the name written in |
| `names.town`, `screen.name.*` | The town's naming screen, with the name you are on picked. You can type a name into it and press its button; `toast.named` then pops up with that name |
| `toast.named` | The line at the top of the screen |
| `garden.*` | The line at the top of the screen, over the town |
| `request.<id>.title`, `.note` | The request board among that day's other notes, for a request on the board; the quest log, for one asked in talk |
| `request.<id>.ask`, `.remind`, `.thanks`, `.spoiled` | The talk box alone, with the villager who asks, and the request's title in its corner |
| `spell.<id>.hint` | The grimoire, with the spell hinted and not yet found |
| `screen.week.open` | The day's summary after the defense night that closes the week (day 7), with its button |
| `screen.week.*`, `week.won`, `week.lost` | The end-of-week page |

Stand-ins, so they do not look like part of the line:

- **A talk is shown as the talk box and nothing else**, at the size the game draws it. For every other screen, **the world behind it is a still picture**: a screen's worth of the town square, or of the tower room. Nobody walks, there is no time of day and no sound. The two pictures (`script/editor/backdrop-town.png`, `backdrop-tower.png`) are taken from the real game by `npm run editor:shots` (after `npm run build`), and must be taken again when the town's or the tower's art changes.
- **The numbers are samples.** The end-of-week page shows 14 monsters, 310 gold, five spells and seven requests; for `screen.week.heartsLost` one villager has died. The villagers' hearts are made up, from one to three. The board shows the notes of the request's own day; a daily job has no day of its own, so its note is shown alone on the board.

If the pictures do not load, the page is still the whole editor, without them. Someone who has asked their browser for less motion gets the words at once everywhere. On a wide page (1280 pixels and up) the picture sits beside the entries; on a narrower one it sits above them and stays in sight while the group scrolls by; on a phone it scrolls with the page. A picture out of sight stops drawing.

## How an edit on the page reaches the game

The page keeps its own copy of the script in its database: one document per entry, holding the lines the page shows (`lines`), the lines the file had the last time the page was brought up to date (`game`), and what the entry is (its label, who says it, its room). An entry whose two sets of lines differ shows as **Not in the game yet**.

Claude runs the sync. The command line tool never talks to the page; Claude reads and writes the page's database with its artifact tools.

1. Claude lists the page's `script` collection to a file (the listing).
2. `npm run script:status -- <listing>` shows each entry edited on the page, with the game's lines and the page's.
3. `npm run script:pull -- <listing>` takes those edits into `script/script.json` and says which it took and which it left on the page, and why.
4. Claude runs the checks (`npm run script:check`, `npm test`) and commits the file.
5. `npm run script:push -- <listing>` writes the documents that bring the page up to date into `.scriptsync/` (not committed), with a list of them in `.scriptsync/manifest.json`.
6. Claude sends the documents named in the manifest to the page. The entries taken no longer show as Not in the game yet.

An edit stays on the page, still marked, when:

- **the file changed the same entry too** since the page was last brought up to date. Neither side is thrown away: the pull leaves it for somebody to choose by hand, and the push tells the page what the file now says (under "What the game has now" on the card) without touching the edit;
- the lines would not fit, or break another rule of the check;
- the game has no such entry any more.

A push also shows the page any line changed in the file, on entries nobody has edited there, and removes entries the game no longer has. `npm run script:push` with no listing writes every entry afresh, for an empty page.

```mermaid
flowchart LR
  file["script/script.json"] --> tables["The game's tables<br/>story, villagers, requests, spells"]
  tables --> game["The game"]
  file --> game
  tables --> cat["The catalogue<br/>src/dev/scriptCatalogue.ts"]
  cat --> check["The check<br/>npm run script:check, npm test"]
  file --> check
  file -- "script:push, sent by Claude" --> db["The page's database<br/>collection script"]
  db <--> page["Script editor page"]
  db -- "listed by Claude, then script:pull" --> file
```

## The entries

The ids name what an entry is. Villagers are `maren`, `wick`, `fen`, `isolde` and `tobin`. Requests are `wick-lantern`, `wick-cat`, `maren-hearth`, `maren-tree`, `tobin-plots`, `tobin-beetles`, `isolde-boulder`, `maren-washing`, `isolde-forge`, `isolde-thorns`, `fen-targets`, `fen-wound` and `fen-wards`. The small daily jobs, filed in the editor under "Daily jobs" and grouped by who asks, are `daily-herbs`, `daily-firewood`, `daily-redcaps`, `daily-ore`, `daily-fish`, `daily-imps`, `daily-caplings`, `daily-shade`, `daily-plots`, `daily-hearth`, `daily-forge`, `daily-lantern`, `daily-washing` and `daily-trough`; they have the same five entries as a request (`request.daily-<id>.title`, `.note`, `.ask`, `.remind`, `.thanks`) and none can be spoiled. Beats are `arrive`, `name`, `follow-maren`, `meet`, `lantern`, `field`, `boulder`, `washing`, `ask-maren`, `follow-wick`, `tower`, `home`, `board`, `practice`, `fen-warning`, `forest`, `gather`, `craft`, `place`, `ready`, `bench` and `brew`. `place` and `ready` come round with each defense night, every third day; each has one entry, filed under its first day (day 4). `npm run script:list` prints every entry with its note and its lines.

"Characters" counts a line as the game shows it, with `{town}` and `{name}` each as a 14-letter name.

| Entry | Where it shows | Lines | Characters a line | Fill-in words |
| --- | --- | --- | --- | --- |
| `card.opening`, `card.home` | The lines of a cutscene: as a new game starts (the mage on the road, the road ahead, the town from above), and the first time he steps into the tower (the room, then the bench, then the bed). The camera has a shot for each line, so keep them in that order | 1 to 4 | 110 | `{name}` |
| `card.omen-first`, `card.omen` | A page over the darkened tower room as the mage wakes on the day of a defense night, read after the day's summary: the first night (day 4), and every later one (day 7, 10 and so on) | 1 to 4 | 110 | `{name}` |
| `card.scout-<raid>`, `card.dusk-<raid>` | The lines under a short cutscene at the east gate on the day of a defense night, one at a time: the scouts, the first time the mage walks into town that day; dusk, as the inn's bell rings at 6 PM, with the night's monsters waiting and its boss behind them. One of each per raid in `src/game/data/waves.ts`: `first` (day 4), `deep`, `briar` and `dusk` (days 7, 10 and 13, then round again). `omenCard` in `src/game/data/story.ts` picks the one for that day's raid (`raidOf(day).id`). Each dusk card says, in the story's words, what leads the raid and what hurts it. A new raid needs both | 1 to 4 | 110 | `{name}` |
| `story.welcome`, `.named`, `.square`, `.sendOff`, `.wickLeads`, `.lane`, `.fenWarning`, `.ringLesson` | A villager's speech in the story. Each line is one page of the talk box | 1 to 4 | 190 | `{town}`, `{name}` |
| `memory.<old spell>` | What the last mage says at one of her old spells, once the mage has cast the same spell back at it: she stands there, pale and see-through, and the lines type out one at a time in the talk box, beside her portrait. `old-fire` (by the tower), `old-wind` (the forest), `old-wall` (the beach), and `old-seal` (the mine's fifth floor). `old-way` is the one she says when he opens that seal, beside [the old stair](architecture/the-way-down.md) under it | 1 to 5 | 130 | none |
| `queen.asks` | What the mage queen says the first time the mage comes up to her in her hall under the mine, before [the duel](architecture/the-duel.md). The lines type out one at a time as the last mage's do, beside her portrait | 2 to 6 | 120 | none |
| `way.shines`, `way.open` | At the top of the screen, on [the way down to the mage queen](architecture/the-way-down.md): the spire's light has reached the old seal, and the old stair is open | 1 | 66 | none |
| `siege.gathers`, `siege.breaks` | The two looks in on the town on [the night the queen attacks](architecture/the-last-attack.md): her monsters gathering as the mage goes down, and going home once she is gone. One line for each shot | 3, 2 | 110 | `{town}`, `{name}` |
| `siege.morning` | The day's page after that night. The first line is its title | 2 to 3 | 44 | none |
| `siege.paused`, `siege.again`, `siege.over` | At the top of the screen: he came back up, he goes down again, and the shield goes down the morning after | 1 | 66 | none |
| `supper.asks` | A villager (Maren, if she lives) asks the mage to the first [supper in the square](architecture/the-supper.md) | 2 to 5 | 120 | `{town}`, `{name}` |
| `supper.laid`, `supper.ready` | At the top of the screen: the table comes out, and supper is ready | 1 | 66 | none |
| `supper.first.<part>` | The last scene of the story, part by part in this order: `opens`, `sit`, `wick`, `isolde`, `tobin`, `lost` (only if somebody died), `fen`, `every`, `closes` | 1 to 3 | 120 | `{town}`, `{name}`, `{who}` in `lost` |
| `supper.opens`, `supper.closes` | The story's line at the start and the end of every later supper, one of them a night | 2 to 8 | 120 | `{town}`, `{name}` |
| `supper.chat.<talk>` | What they talk over at a later supper, one talk a night. Who says each line is in `CHATS` in `src/features/supper/rules/tables.ts` | 3 | 120 | `{town}`, `{name}` |
| `supper.page.today`, `.tomorrow`, `.days` | The page between two days: when the next supper is | 1 | 44 | `{n}` in `.days` |
| `supper.end.line`, `supper.end.button` | The last page of the story | 1 | 60, 18 | `{town}`, `{name}` |
| `growth.level` | The growing town, a line at the top of the screen: the town has reached a level | 1 | 60 | `{n}`, the level |
| `growth.stones`, `.laid.<building>`, `.travellers`, `.woke.<what>`, `.way.<element>`, `.bathed`, `.hill` | The growing town, a line at the top of the screen: a load of stone has come, stones are laid for a building, the travellers arrive, a building wakes, where the way gate leads, out of the bath, the hill is clear | 1 | 60 | none |
| `growth.lay.title`, `.plans.title`, `.lay.button`, `growth.choose.title`, `.choose.stay` | The heading and the button of the list of homes and of the choice between the travellers | 1 | 24 a heading, 16 and 14 a button | none |
| `growth.<home>.offer`, `growth.lay.cat` | In the list of homes, its owner on what the stone house will do; Maren in its place while Wick's cat is stuck on her roof | 1 | 76, 64 | none |
| `growth.sela.*`, `growth.orrin.*` | A traveller: `offer` on their card in the choice (84 characters), and over their head when the mage talks to them, `next` while the other builds first, `site` while their building goes up, `home` once it stands | 1 | 48 | none |
| `beat.<id>.goal` | The quest tracker's line (and the quest log's) while it is the thing to do | 1 | 40 | `{n}`, `{of}` in `beat.meet.goal` only |
| `beat.<id>.hint` | How to do it, under the goal in the quest log. May be empty | 0 or 1 | 44 | keys |
| `beat.<id>.touch` | Shown in place of the hint on a phone or tablet. May be empty: the hint is then reused if it names no key | 0 or 1 | 44 | none |
| `beat.<id>.ask`, `beat.lantern.told` | For the beats that are a villager's job ([the casting lessons](architecture/lessons.md): `lantern`, `field`, `boulder`, `washing`, `practice`): stand in for the goal before the villager has asked, and once the lantern is lit | 1 | 40 | none |
| `names.town` | The names the naming screen offers. The first is the town's name if the player never names it | 1 to 10 | 14 (each 2 to 14 letters) | none |
| `names.mage` | The mage's name: written in on his naming screen as a new game begins, and his name unless the player types another (and in any game that is not a new one) | 1 | 14 (2 to 14 letters) | none |
| `villager.<id>.hello` | The first time the mage talks to them | 1 | 150 | `{town}`, `{name}` |
| `villager.<id>.day` | By day: one line per talk, in order, then round again | 1 to 8 | 150 | `{town}`, `{name}` |
| `villager.<id>.peace` | By day in place of those, once no monster comes to the town any more (after [the mage queen's end](architecture/the-supper.md)) | 1 to 8 | 150 | `{town}`, `{name}` |
| `villager.<id>.evening`, `.hurt` | At home after 6 PM; while they are injured | 1 | 150 | `{town}`, `{name}` |
| `villager.<id>.wet`, `.muddy` | Over their head, as a spell soaks them or turns them muddy | 1 | 48 | `{town}`, `{name}` |
| `villager.<id>.saw.good`, `.bad`, `.wonder` | Over their head, as they see the mage do something good, a mistake, or something strange | 1 | 48 | `{town}`, `{name}` |
| `villager.<id>.takes.good`, `.bad`, `.wonder` | Over their head, when another villager tells them of one | 1 | 48 | `{town}`, `{name}` |
| `gossip.<deed>` | Over a villager's head as they pass the news on. A second line is for the one it was done to | 1 or 2 | 64 | `{who}`, `{count}` where the deed has them, and `{name}` |
| `news.<deed>.<villager>` | Once, the next time the mage talks to them. The first line is for one who saw it, the second for one who was told, a third for the one it was done to | 1 to 3 | 150 | the same, and `{teller}` |
| `asked.<id>.title`, `.note`, `.ask`, `.heard`, `.remind`, `.thanks` | A request made because of something that happened. `.ask` is for one who saw it, `.heard` for one who was told | 1 | as a request's | `{who}`, `{count}`, `{teller}` and `{name}` in the last four but `.thanks`, which has `{name}` only |
| `request.<id>.title` | The board, the quest log and the quest tracker on screen | 1 | 24 | none |
| `request.<id>.note` | The note on the board, or the entry in the log for a request asked in talk | 1 | 110 | none |
| `request.<id>.ask`, `.remind`, `.thanks` | What the villager says to offer it, while it is open, and once it is done | 1 | 150 | `{town}`, `{name}` |
| `request.<id>.spoiled` | What they say when a spell ruins it. Only requests a spell can spoil have one (today `tobin-beetles`) | 1 | 150 | `{town}`, `{name}` |
| `spell.<id>.hint` | Written in the grimoire, in quotes, when a villager or a request points at the spell, until the mage casts it | 1 | 90 | none |
| `screen.mage.title` | The heading of the screen that names the mage as a new game begins. It shares `screen.name.confirm` for its button | 1 | 20 | none |
| `screen.name.title`, `.prompt`, `.help`, `.confirm` | The town's naming screen: heading, the line under it, the help line, the button (on the mage's naming screen too) | 1 | 20, 44, 46, 16 | none |
| `toast.named` | Pops up at the top of the screen once the town is named | 1 | 32 | `{town}` |
| `garden.seeds`, `.dry`, `.growing`, `.full` | Pops up at the top of the screen to say why nothing happened in the garden: the interact key at an empty plot with no seeds in the pack, at a crop not watered today, at a watered crop not ripe yet; and an earth spell when the garden already has all the plots it can hold | 1 | 60 | none |
| `screen.week.open` | The button on the summary of the night that closes the week (day 7) that opens the end-of-week page | 1 | 14 | none |
| `screen.week.title` | The end-of-week page's heading | 1 | 34 | `{week}`, `{town}` |
| `screen.week.requests`, `.spells` | Rows of the page: requests done, spells found | 1 | 30 | `{n}`, `{of}` |
| `screen.week.hearts`, `.monsters`, `.gold` | Rows of the page: hearts earned, monsters beaten, gold earned | 1 | 30 | `{n}` |
| `screen.week.heartsLost` | The hearts row when a villager died | 1 | 42 | `{n}`, `{lost}` |
| `screen.week.next` | The page's button | 1 | 16 | `{n}` |
| `week.won`, `week.lost` | The closing lines of the page after a night won or lost | 1 or 2 | 44 | `{town}` |

`npm run script:list` and the page show the same numbers, worked out from the game.

## Fill-in words

The game puts a value in place of these as it shows the line. Anywhere else the check flags them.

- `{town}`: the town's name. In the story's speeches, everything a villager says, the looks in on the town (`siege.gathers`, `siege.breaks`), `toast.named`, `screen.week.title` and `week.won` and `week.lost`.
- `{name}`: the mage's name, which the player gives him as a new game begins (`names.mage` unless they type another). In the story's cards and speeches, everything a villager says in the talk box or over their head, and the gossip they pass on. A card is read before the town has a name, which is why cards have `{name}` and not `{town}`.
- `{n}` and `{of}`: a count and the total, as in "Meet the villagers {n}/{of}". `{n}` alone is a number on the end-of-week page; in `screen.week.next` it is the day that starts next.
- `{who}`, `{count}` and `{teller}`: who it was done to, how many (as that villager tells it), and who told them. In `gossip`, `news` and `asked` entries.
- `{week}`: first, second and so on.
- `{lost}`: how many villagers died.
- Keys, in square brackets, only in a beat's hint: `[interact]`, `[cast]`, `[dodge]`, `[lock]`, `[bag]`, `[craft]`, `[requests]`, `[grimoire]`, and `[rune0]` to `[rune3]` for the fire, water, earth and wind runes. Each becomes the key the player has set for it. On a touch screen there are no keys, which is what the touch line is for.

## What the check complains about

`npm run script:check` (and `npm test`, and the page's flags) names each problem in a sentence:

- an entry the game reads is missing, or the file has one it does not read;
- too few or too many lines;
- a line that is empty, starts or ends with a space, or is longer than its room;
- a fill-in word where the game does not fill it in;
- a town name shorter than 2 letters, or offered twice.

## When the code needs new text

New text is a new entry, never a string in the code.

1. Give it a row in `src/dev/scriptCatalogue.ts`: its id, section, group, label, who says it, a note on when it shows, its room in characters, its fewest and most lines, and the fill-in words it may use. Entries for a new villager, request, spell or beat come by themselves from the game's tables.
2. Add its lines to `script/script.json`, in the same layout.
3. Read it in the code with `line(id)` (one line), `lines(id)` (all of them) or `maybe(id)` (may be empty), from `src/game/script.ts`; `fill` and `withTown` put in the fill-in words.
4. Run `npm run script:check` and `npm test`: `tests/script.ts` fails if the file and the catalogue disagree.
5. A new family of entries also gets a row in the tables above, and a picture in `sceneFor` in `src/dev/scriptPreview.ts`. Until it has one, its picture says there is no picture for it.

The next push gives the page a card for the new entry.

## Republishing the editor page

The page's source is `script/editor/index.html`, and its pictures are `src/dev/scriptPreview.ts`. The source file alone has no pictures: its last script tag points at `scriptPreview.ts`, which only the build packs in. So the page is built before it is published:

1. `npm run build:editor` packs the page, the pictures, the game's screens they draw with and the art they need into one file, `dist-editor/index.html` (about 1.1 MB; `dist-editor/` is not committed).
2. Claude publishes `dist-editor/index.html` as `index.html` to the same artifact page, as a new version.

The database and its declaration belong to the page, so every entry and every unsynced edit carries over. The page carries its own copy of the game's screens, so it is built and published again when the page changes, when `scriptPreview.ts` changes, and when a screen it draws (the talk box, the board, the naming screen and the rest) or their art changes. The page's own look is game art too: a change to the UI kit's panel or button sprites, the fonts, the story marker or the grass strip changes the page, so it is rebuilt and republished then as well. When the catalogue's rows change (a new entry, a new note or limit), a push updates the page's documents to match.

The pictures have been checked in a headless browser against a stand-in for the page's database (`tests/editorBrowser.ts`), not on the published page itself.
