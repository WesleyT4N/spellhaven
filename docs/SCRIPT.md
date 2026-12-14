# The script

The script is the game's words: the story cards, what the villagers say, the goals at the top of the screen, the request notes, the grimoire's hints, and the labels of the naming screen and the end-of-week page. It lives in one file, `script/script.json`. Nothing in the code repeats it, so a line changed there is the line the player reads.

Not every word is in the script yet. The names of villagers, items, spells and runes, the bag's and the grimoire's descriptions, most of the short lines that pop up at the top of the screen, and the menus' labels are still written in the code.

The file is a list of entries. Each entry has an id and a list of lines:

```json
"villager.maren.hello": [
  "So you're the new mage! I'm Maren. I run the inn, and most days the rest of the town as well. Welcome, welcome."
],
```

Some entries are one line. Some are several: the pages of a speech, or the lines a villager says in turn. A few may be left empty (`[]`).

## Three ways to change a line

1. **On the script editor page**, [https://claude.ai/artifact/ADwgRXjStxjck944K94yEf](https://claude.ai/artifact/ADwgRXjStxjck944K94yEf). One card per entry, with a text box per line, a bar showing how much of the line's room is used, and a flag on anything that would not fit. The filters show All, Not in the game yet, or Problems; the search box finds a word or a name. The page saves as you type, for everyone who has it open. "Copy as script.json" copies the whole script in the file's layout.
2. **By hand**, in `script/script.json`.
3. **By asking Claude** to change it.

All three end in the same file. An edit on the page reaches the game only when Claude syncs it into the file (below).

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

The ids name what an entry is. Villagers are `maren`, `wick`, `fen`, `isolde` and `tobin`. Requests are `wick-lantern`, `wick-cat`, `maren-hearth`, `maren-tree`, `tobin-plots`, `tobin-beetles`, `isolde-forge`, `isolde-thorns`, `fen-wound` and `fen-wards`. Beats are `arrive`, `name`, `follow-maren`, `meet`, `lantern`, `follow-wick`, `tower`, `home`, `board`, `fen-rune`, `forest`, `gather`, `bench`, `brew`, `fen-warning`, `craft`, `place` and `ready`. `npm run script:list` prints every entry with its note and its lines.

"Characters" counts a line as the game shows it, with `{town}` as a 14-letter name.

| Entry | Where it shows | Lines | Characters a line | Fill-in words |
| --- | --- | --- | --- | --- |
| `card.opening`, `card.home` | A page over a dark screen: as a new game starts, and the first time the mage steps into the tower | 1 to 4 | 110 | none |
| `story.welcome`, `.named`, `.square`, `.wickLeads`, `.lane`, `.fenRune`, `.fenWarning` | A villager's speech in the story. Each line is one page of the talk box | 1 to 4 | 190 | `{town}` |
| `beat.<id>.goal` | The goal at the top of the screen while it is the thing to do | 1 | 40 | `{n}`, `{of}` in `beat.meet.goal` only |
| `beat.<id>.hint` | A smaller line under the goal: how to do it. May be empty | 0 or 1 | 44 | keys |
| `beat.<id>.touch` | Shown in place of the hint on a phone or tablet. May be empty: the hint is then reused if it names no key | 0 or 1 | 44 | none |
| `beat.lantern.ask`, `beat.lantern.told` | Stand in for the lantern goal before Wick has asked, and once the lantern is lit | 1 | 40 | none |
| `names.town` | The names the naming screen offers. The first is the town's name if the player never names it | 1 to 10 | 14 (each 2 to 14 letters) | none |
| `villager.<id>.hello` | The first time the mage talks to them | 1 | 150 | `{town}` |
| `villager.<id>.day` | By day: one line per talk, in order, then round again | 1 to 8 | 150 | `{town}` |
| `villager.<id>.evening`, `.hurt` | At home after 6 PM; while they are injured | 1 | 150 | `{town}` |
| `request.<id>.title` | The board, the request log and the tracker on screen | 1 | 24 | none |
| `request.<id>.note` | The note on the board, or the entry in the log for a request asked in talk | 1 | 110 | none |
| `request.<id>.ask`, `.remind`, `.thanks` | What the villager says to offer it, while it is open, and once it is done | 1 | 150 | `{town}` |
| `request.<id>.hint` | A line in the request log pointing at ways to solve it. May be empty | 0 or 1 | 110 | none |
| `request.<id>.spoiled` | What they say when a spell ruins it. Only requests a spell can spoil have one (today `tobin-beetles`) | 1 | 150 | `{town}` |
| `spell.<id>.hint` | Written in the grimoire, in quotes, when a villager or a request points at the spell, until the mage casts it | 1 | 90 | none |
| `screen.name.title`, `.prompt`, `.help`, `.confirm` | The naming screen: heading, the line under it, the help line, the button | 1 | 20, 44, 46, 16 | none |
| `toast.named` | Pops up at the top of the screen once the town is named | 1 | 32 | `{town}` |
| `screen.week.open` | The button on the defense night's summary that opens the end-of-week page | 1 | 14 | none |
| `screen.week.title` | The end-of-week page's heading | 1 | 34 | `{week}`, `{town}` |
| `screen.week.requests`, `.spells` | Rows of the page: requests done, spells found | 1 | 30 | `{n}`, `{of}` |
| `screen.week.hearts`, `.monsters`, `.gold` | Rows of the page: hearts earned, monsters beaten, gold earned | 1 | 30 | `{n}` |
| `screen.week.heartsLost` | The hearts row when a villager died | 1 | 42 | `{n}`, `{lost}` |
| `screen.week.next` | The page's button | 1 | 16 | `{n}` |
| `week.won`, `week.lost` | The closing lines of the page after a night won or lost | 1 or 2 | 44 | `{town}` |

`npm run script:list` and the page show the same numbers, worked out from the game.

## Fill-in words

The game puts a value in place of these as it shows the line. Anywhere else the check flags them.

- `{town}`: the town's name. In the story's speeches, everything a villager says, `toast.named`, `screen.week.title` and `week.won` and `week.lost`.
- `{n}` and `{of}`: a count and the total, as in "Meet the villagers {n}/{of}". `{n}` alone is a number on the end-of-week page; in `screen.week.next` it is the day that starts next.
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
5. A new family of entries also gets a row in the table above.

The next push gives the page a card for the new entry.

## Republishing the editor page

The page's source is `script/editor/index.html`. When it changes, Claude publishes it again to the same artifact page, as a new version. The database belongs to the page, so every entry and every unsynced edit carries over. When the catalogue's rows change (a new entry, a new note or limit), a push updates the page's documents to match.
