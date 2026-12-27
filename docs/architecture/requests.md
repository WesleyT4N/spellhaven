# Requests

`src/game/requests.ts`, `src/game/goals.ts` and the table `src/game/data/requests.ts`. A request is a row: who asks, the day it opens and how many days it stays, whether it is pinned to the board or asked in talk, its goal, and what it pays. Its words come from the script: `worded` gives each row in `ROWS` its title, note, ask, reminder, thanks and spoiled line from the entries `request.<id>.*` (see [The script](script.md)). `REQUESTS` has the thirteen requests of the first week: the design doc's ten drafts, and three more that teach casting (`isolde-boulder`, `maren-washing` and `fen-targets`, see [Learning to cast](lessons.md)). Beside them are seventeen small daily jobs (`DAILIES`, see [Daily jobs](#daily-jobs) below), and `ALL_REQUESTS` is both tables and the asks villagers make because of something that happened (`ASKED`, from `data/asks.ts`, see [The town's memory and gossip](memory.md)), which is what the rules walk. What changes during play is in `world.requests`.

A goal is built from these kinds, and `any` and `all` nest, so a request can have several solutions. All that the rules know of a kind is its case in `partOf` (`goals.ts`): how it is counted and from which events, when it is met, which props it touches, and what the mage must know to do it. A new kind is a line of the type `Goal` and a case there.

| Goal | Met when |
| --- | --- |
| `tag` | An effect with that tag from the mage's spell lands on the named prop or actor, `count` times |
| `items` | The mage talks to the villager with that many of the item in the bag; they are taken |
| `defeat` | The named actor dies |
| `push` | The named actor has been pushed that far in total |
| `deed` | Another system called `noteDeed(world, name)`. Placing a defense within 240 pixels of a gate notes `ward-east-gate` or `ward-south-gate` (and the dev command `deed` notes anything) |
| `stage` | A prop of the request's area is in that stage, however it got there (a bramble patch burned away) |
| `quench` | None of the named props is Burning, once the mage has doused or smothered at least one ([lasting states](states.md)). It counts each fire he put out, out of those put out and those still burning, so a fire fanned onto another prop adds to the job |
| `tide` | The named prop of the request's area is still dry when the tide turns; the sea reaching it spoils the request ([The tide](tide.md)) |
| `any`, `all` | One of its parts is met; all of them are |

```mermaid
stateDiagram-v2
  [*] --> open: its day comes (request-opened)
  open --> open: taken from the board, asked in talk or first progress (request-taken)
  open --> done: goal met (request-done, granted, friendship)
  open --> failed: a spoil effect landed (request-failed spoiled)
  open --> expired: its last day passed (request-failed expired)
  open --> closed: its villager died (request-failed closed)
  done --> [*]
  failed --> [*]
  expired --> [*]
  closed --> [*]
```

```mermaid
flowchart TD
  d["a new day"] --> ex["open requests past their last day expire,<br/>requests whose day has come open:<br/>props go to their opening stage, an obstacle is placed"]
  ex --> tk["intent.take: the board's note is taken<br/>(its spell hint goes in the grimoire)"]
  tk --> ev["this step's events from the mage, in the request's area:<br/>effect-landed, actor-died, actor-pushed"]
  ev --> sp{"a spoil tag landed<br/>on its prop?"}
  sp -- yes --> fail["failed: prop goes to its spoiled stage"]
  sp -- no --> cnt["add to the counts, report request-progress"]
  cnt --> met{"goal met?"}
  met -- yes --> pay["done: grant() pays gold, items and XP,<br/>addFriendship pays hearts,<br/>prop goes to its finished stage, obstacle removed"]
  talk["stepTalk -> requestTalk(villager)"] --> hand["hand in items if the bag holds them,<br/>else thanks or sorry (once), ask (takes it), or remind"]
  hand --> met
```

- `stepRequests` runs after everything it watches, so it reads the step's finished events. Effects count only when the mage's spell landed them and he is in the request's area.
- A request does not have to be taken first: doing what it asks counts anyway and takes it on the way. Taking it is what puts it in the quest log and its spell's hint in the grimoire.
- A prop a request changes lists its other sprites in `stages`, and `world.areas[area].props[id].stage` says which is showing (`propStage`, in `src/game/stages.ts`). The lantern lights, Tobin's plots darken (the garden's wet soil), the hearth goes cold and is relit, the forge glows, the cabbages crawl with beetles or burn, the cat moves between the ground and the roof, the inn's washing line hangs wet or scorched and the trough by Tobin's farmhouse stands empty (the last two only for daily jobs).
- A request's `lights` sets props of its area alight as it opens (`lightProp`); when it ends, the states of those props and of its `quench` props are cleared.
- A request can put an `obstacle` actor in the world (the fallen tree on the east road). It is an ordinary actor on the `wild` team, so spells hurt and push it and collision stops at it; it never thinks or moves by itself.
- Requests pay through `grant()` and `addFriendship`, so XP from a request opens the second rune slot like any other XP.
- `villagerMark(world, id)` says what to draw over a villager: something to ask, thanks to give, or items the mage can hand in.

![The request board on day 2 with one note taken](../media/requests.png)

On screen: using the board in the square opens the request board (`overlays/board.ts`). Wes decided (2026-12-22) that it is a list: down its left side a row for each note, with its title, the days left by a moon and the reward as icons, and beside it the picked note in full, as the quest log shows a request (`overlays/requestDetail.ts`). The Take button, confirm or a second tap on the row takes it; a note he has taken has a tick in place of its pin. R opens the quest log, which lists the story's goal, what he has taken with the ways to do it and its progress, and what has ended; one quest at a time shows in the quest tracker under the clock (see [The quest tracker and the quest log](quests.md)). A mark floats over the board and over a villager with something to say.

Old Fen's request to ward the gates is finished by placing a defense near each gate (see [The defense night](defense-night.md)). It is marked `raids`, so it is never asked once the attacks are over. The fish and thorns some requests want can be bought at the store, and thorns also drop from Bramble Imps.

## Daily jobs

Decided by Wes (2026-12-14): besides the week's requests, the villagers post small jobs fresh each morning, some pinned to the board and some asked for by talking, of three kinds (fetching something, hunting in the forest, and a chore done with a spell on something in the town), and they pay gold and a little friendship. A daily job is an ordinary request row with `daily` set, an id that starts `daily-`, no day of its own (`day` 0) and one day open (`openDays` 1), so taking it, counting, paying, talk and the screens are the same as for any request. Its words are the script's entries `request.daily-<id>.*`.

There are seventeen, in `DAILY_ROWS` in `data/requests.ts`:

| Kind | Jobs |
| --- | --- |
| Fetching (handed over by talking to the villager) | Maren's herbs, Isolde's firewood, Fen's redcaps and Isolde's ore on the board; Wick's fish asked in talk |
| Hunting (beaten in the forest) | Fen's two Bramble Imps, Tobin's two Caplings and Fen's Lantern Shade, all on the board |
| Chores (a spell on a town prop), all asked in talk | Tobin's plots watered, Maren's hearth lit (or two firewood handed over), Isolde's forge heated twice, Wick's lantern lit, Maren's washing dried with wind (fire scorches it and spoils the job), Tobin's trough filled with water |
| Chores made for lasting states | Tobin's hay fire put out, asked in talk: the job opens with two of his three bales Burning (`lights`), fed so they never burn out, and asks for every fire out (`quench`); wind fans it onto the third bale. Fen's brambles cleared from the forest path, on the board: the four patches go back to stage 0 as it opens and each must reach stage 1 (`stage`), which a patch does when its fire burns out; wind on a burning patch spreads the fire to the next |
| A chore for the tide | Isolde's nets kept dry, asked in talk: the nets lie on the beach's net flat (stage 1 while the job is open) and the evening tide comes up the creek to it; the job is done when the tide turns with them dry (`tide`), and fails if the sea reaches them, leaving them tangled (stage 2, `nets-tangled.png`). An Earth Wall across the creek's neck does it. Offered only once the mage knows the Wall shape |

A chore that reuses a prop a week's request also changes names that request in `waitsFor` (`tobin-plots`, `maren-hearth`, `isolde-forge`, `wick-lantern`, `maren-washing`) and is not asked until that request has opened and ended. The trough (`trough`, east of Tobin's farmhouse) is a prop of its own, so its job needs no wait. The washing line is `washing`, in the gap west of the inn. While the job is open the washing is at stage 1, wet, and the trough at stage 1, empty, and the spell puts them back to stage 0. Fire on the wet washing spoils the daily job (Maren's first one on day 1 it leaves alone) and leaves it at stage 2, scorched (`washing-scorched.png`).

`world.requests.dailyJobs` says whether a world has daily jobs. `newGame` sets it; a plain `newWorld` has none, like the story, so tests and dev scripts get only the week's requests unless they ask. Each morning `newDay` first runs out yesterday's jobs: one the mage took and did not finish fails as `expired` like any request, and one nobody took comes off with no event at all. Then, from day 2 (`DAILY.from`), `openDailies` opens two, less one for each ask still open because of something that happened (Wes's pick: those come first):

```mermaid
flowchart TD
  m["a new day (newDay)"] --> out["yesterday's daily jobs run out:<br/>taken and not done: request-failed expired<br/>never taken: expired, nothing reported"]
  out --> on{"world.requests.dailyJobs<br/>and day 2 or later?"}
  on -- no --> stop["no daily jobs today"]
  on -- yes --> fits["dailyFits for each of DAILIES:<br/>its villager is alive, it was not yesterday's,<br/>the week request it waitsFor has ended,<br/>no open request uses its props,<br/>and the mage knows a rune for its spell (castable)"]
  fits --> board["pick one board job<br/>with the world's rng"]
  board --> talk["pick one talk job from another villager,<br/>or from the same one if no other fits"]
  talk --> opened["both open: request-opened,<br/>props go to their opening stage"]
```

A job pays 8 to 15 gold, `DAILY.xp` (3) XP and `DAILY.hearts` (a quarter of a heart, 25 friendship points). `rewardLine` in `scenes/requestText.ts` words a part of a heart as the villager liking you a little more, where a whole heart or more is counted. On screen a daily job is a note on the board or a mark over its villager like any request, and the log lists it while it is taken and open; once it has ended the log lists it with the week's requests, newest first, unless he never took it (`logEntries` in `overlays/requests.ts`).

Placeholders, all Claude's picks: which seventeen jobs there are and who asks for each, every number (the gold, the XP, the quarter heart, what each asks for and how many), one job from the board and one by talk each morning, the start on day 2, and where the washing line and the trough stand.

Placeholders of the week's requests: every line, title, day, reward and count, where each prop stands, the cat's name, and the R key.
