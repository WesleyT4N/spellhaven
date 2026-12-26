# Features in folders of their own

A feature is a part of the game that lives in one folder, `src/features/<name>/`: its rules, its tables, how it looks and sounds, and its dev tools. The mine was the first (Wes picked it as the trial, 2026-12-21), [the last mage's trail](trail.md) is the second and [the growing town](growing-town.md) the third; [raising the tower](raising-the-tower.md), [the duel with the mage queen](the-duel.md), [the way down to her](the-way-down.md), [the night she attacks](the-last-attack.md), [supper in the square](the-supper.md) and [the casting lessons](lessons.md) have theirs too. [Wood cutting](wood-cutting.md) is the first of the older systems to be moved into one; everything else is still spread over `src/game/`, `src/scenes/` and `src/dev/` as [Where each system plugs in](plugging-in.md) says.

**Why.** Before, adding the mine edited 19 shared source files: one for its step, one for its events, one for its sounds, one for its effects and so on. Two features built at the same time met in every one of them. A feature in its own folder is written there, and the shared files hold a list it adds one line to.

```mermaid
flowchart LR
  subgraph own ["src/features/mine/"]
    direction TB
    rules["rules/<br/>its step, floors, tables, events"]
    content["content.ts<br/>monsters, items, areas"]
    look["look.ts<br/>effects, sounds, music, blows"]
    tools["dev.ts<br/>script commands, snapshots, map marks"]
    rules --> content
    rules --> look
    rules --> tools
  end
  subgraph lists ["src/features/: the lists"]
    direction TB
    lc["content.ts"]
    lr["rules.ts"]
    le["events.ts"]
    ll["looks.ts"]
    lv["views.ts"]
    lt["tools.ts"]
  end
  content --> lc
  rules --> lr
  rules --> le
  look --> ll
  trail["src/features/trail/<br/>look/view.ts: what it shows<br/>from frame to frame"] --> lv
  growing["src/features/growing/<br/>changes the town and the hill,<br/>the mage's numbers, and has menus of its own"] --> lists
  tools --> lt
  lc --> tables["game/data/monsters.ts, items.ts,<br/>areas/index.ts, here.ts, effects.ts, mage.ts"]
  lr --> world["game/world.ts<br/>its slot, its steps, a new game, arrivals"]
  le --> events["game/events.ts, intent.ts<br/>the GameEvent and Act unions"]
  ll --> scenes["scenes/: sound.ts, worldFx.ts,<br/>worldRecipes.ts, hitFeelView.ts, worldStage.ts"]
  lv --> play["scenes/: worldLooks.ts, which makes<br/>and steps them, play.ts, worldStage.ts"]
  lt --> dev["dev/: script.ts, snapshots.ts, ascii.ts,<br/>scriptCatalogue.ts, scriptPreview.ts, week.ts"]
```

What each list takes is a type in `src/features/kinds.ts`. There are six lists and not one because the game's tables are read by the modules a feature's rules are built on, and the sounds and effects by the modules its view is built on: a single list would close an import loop.

| List | A feature hands in | Who reads it |
| --- | --- | --- |
| `content.ts` | `FeatureContent`: rows of the monster and item tables, what the store sells because of it, now or at a level still to come (`shelf`), areas, which of those lie under a roof or a mountain so that no weather comes in (`under`), areas that stand differently from one World to another (`areaIn`: its own, or one of the game's, which one feature at most may change), what it stands on areas that are not its own (`stands`), the names of people it brings (`names`), what it does to the mage's numbers (`dealt`, his damage by element; `taken`, his share of a blow; `manaSteps`, how fast mana comes back), what share of a hit one of its own monsters takes (`takes`), when it holds the day's clock still (`holdsClock`), which villagers it has taken over for now (`keeps`), and, in the table `FEATURE_USES`, the touch button's word for each `use` of its props | The tables, `AREAS`, `sky.ts`, `builtArea` and `areaIn`, `data/deeds.ts`, `effects.ts`, `mage.ts`, `villagers.ts` and `gossip.ts` (`takenUp`), `useHint.ts` |
| `rules.ts` | Its slot in the World (`FeatureSlots`, `newSlots`) and `FeatureRules`: `step`; `after`, a step that sees which requests were finished and what a menu asked for; `begin`, what a new game starts with; `foes`, the step of monsters it steps itself (rows marked `own`), just before `stepMonsters`; and `arrive`, where the mage comes out when he walks into one of its areas | `World`, `newWorld`, `newGame` (`beginFeatures`), `stepWorld` (`stepFeatures`, after `stepLessons` and before `stepDrops`; `featuresAfter`, after `stepRequests` and before `stepMemory`), `stepCrossing` (`arriveBy`) |
| `events.ts` | Its event types, a table that names each, and what its menus may ask of the rules (`FeatureAct`) | `GameEvent`, `Act`; the scenes ask `isFeatureEvent` |
| `looks.ts` | `FeatureLook`: per event the sounds, effects, blow and the line at the top of the screen (`toast`); what steams or burns on its props (`props`); its monsters' attack sounds, its areas' music and steady noise (`ambience`), what plays now where that is not one track for an area (`track`: a track, or `quiet` for none), which areas are lit as the dead of night, what the page between two days says once no attack is to come (`morning`) and what grew over the day, as a level and a bar (`grew`); and its effects, the ones that play once (`FEATURE_BURSTS`) and the ones that go on while they are held (`FEATURE_STEADY`) | `soundsForEvents`, `fxFromEvents`, `HitFeelView.onEvents`, `toasts.ts`, `propFx.ts`, `musicFor`, `BURSTS`, `STEADY`, the light in `worldStage.ts`, `daySummary.ts` |
| `views.ts` | `FeatureView`: what it shows that lasts longer than an event. Effects held each step, marks over heads, a scene with someone who is only a memory, a look in on somewhere else (`takeVision`, see [A look in on somewhere else](scenes.md#a-look-in-on-somewhere-else)), a scene in which people talk among themselves (`takeFilm`, see [Cutscenes](scenes.md#cutscenes)), a menu or a spoken line when the mage uses one of its props (`used`), a prop drawn by the feature while it changes (`busy`, `draw`), what came down with a thud, and to which side (`takeThud`), a point the camera should look toward for a moment (`gaze`), lights, sprites and shapes of its own on the stage (`stage`), a part of the HUD (`hud`, `hudText`, and `hudRoom`, the place it takes, so the messages keep clear of it), and props that can speak (`speakers`) | `WorldLooks`, which makes one of each with every game (`newViews`), tells it the events and steps it; `PlayScene`, for the scenes it opens, the camera and the HUD; `WorldStage`, for the marks, the lights and what it draws; and the portraits of those people (`FEATURE_FACES`), for the script editor's previews |
| `tools.ts` | `FeatureTools`: script commands, how `area <id>` enters its areas, snapshot recipes (at least one: a feature comes with a quick way to try it, see [Playtest menus](playtest-tools.md)), letters on the text map, its entries of the script and how the editor previews them (`script`, `preview`: a screen of its own, or one of the shared ones by name, such as `page` for a page of the story and `toast` for a line at the top of the screen, or who says each line, for the talk box: `by`), what the week's bot does about it each morning (`errands`), and how it gets an item only the feature gives (`fetch`) | `COMMANDS`, `RECIPES`, `asciiMap`, `scriptCatalogue`, `sceneFor`, `playWeek` |

**Adding one.** Make the folder with `rules/`, `content.ts`, `look.ts` (or a folder `look/`) and `dev.ts` (or a folder `dev/`) (leave out what it does not need) and add it to each list it has something for. The compiler and the lint find what is missing: a new event type without a case for its sound and its effect, or without a name in its table, does not pass.

**What stays outside the folder.** Its assets are under `assets/` like all the game's, its tests in `tests/`, its page in these docs. A shared table may name a feature's row by its id, as the raids name the mine's monsters (`data/waves.ts`), and a shared area may have an exit into a feature's (the town's, to the mountain).

**Rules** (`tests/layers.ts` checks them). A feature's `rules/` and `content.ts` keep the rules' layer: nothing from the engine, the scenes or the dev tools. Its look imports no dev tools. The rest of the game reaches a feature only through the six lists, and no feature reaches into another's folder. Only the dev tools import `tools.ts`, and a player build that holds any dev code fails (`scripts/devOnly.ts`, see [Build and publish](build.md)).
