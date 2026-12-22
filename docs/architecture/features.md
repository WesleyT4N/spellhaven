# Features in folders of their own

A feature is a part of the game that lives in one folder, `src/features/<name>/`: its rules, its tables, how it looks and sounds, and its dev tools. The mine was the first (Wes picked it as the trial, 2026-12-21) and [the last mage's trail](trail.md) is the second; everything else is still spread over `src/game/`, `src/scenes/` and `src/dev/` as [Where each system plugs in](plugging-in.md) says.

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
  tools --> lt
  lc --> tables["game/data/monsters.ts, items.ts,<br/>areas/index.ts, here.ts"]
  lr --> world["game/world.ts<br/>its slot, its step, arrivals"]
  le --> events["game/events.ts<br/>the GameEvent union"]
  ll --> scenes["scenes/: sound.ts, worldFx.ts,<br/>worldRecipes.ts, hitFeelView.ts, play.ts"]
  lv --> play["scenes/play.ts"]
  lt --> dev["dev/: script.ts,<br/>snapshots.ts, ascii.ts"]
```

What each list takes is a type in `src/features/kinds.ts`. There are six lists and not one because the game's tables are read by the modules a feature's rules are built on, and the sounds and effects by the modules its view is built on: a single list would close an import loop.

| List | A feature hands in | Who reads it |
| --- | --- | --- |
| `content.ts` | `FeatureContent`: rows of the monster and item tables, areas, areas that stand differently from one World to another (`areaIn`), and what it stands on areas that are not its own (`stands`) | The tables, `AREAS`, `areaIn` |
| `rules.ts` | Its slot in the World (`FeatureSlots`, `newSlots`) and `FeatureRules`: `step`, and `arrive`, where the mage comes out when he walks into one of its areas | `World`, `newWorld`, `stepWorld` (`stepFeatures`, after `stepLessons` and before `stepDrops`), `stepCrossing` (`arriveBy`) |
| `events.ts` | Its event types, and a table that names each | `GameEvent`; the scenes ask `isFeatureEvent` |
| `looks.ts` | `FeatureLook`: per event the sounds, effects and blow; its monsters' attack sounds, its areas' music, which areas are lit as the dead of night; and its effects, the ones that play once (`FEATURE_BURSTS`) and the ones that go on while they are held (`FEATURE_STEADY`) | `soundsForEvents`, `fxFromEvents`, `HitFeelView.onEvents`, `musicFor`, `BURSTS`, `STEADY`, the play scene's light |
| `views.ts` | `FeatureView`: what it shows that lasts longer than an event. Effects held each step, marks over heads, and a scene with someone who is only a memory | `PlayScene`, which makes one of each with every game (`newViews`) |
| `tools.ts` | `FeatureTools`: script commands, how `area <id>` enters its areas, snapshot recipes, letters on the text map | `COMMANDS`, `RECIPES`, `asciiMap` |

**Adding one.** Make the folder with `rules/`, `content.ts`, `look.ts` (or a folder `look/`) and `dev.ts` (leave out what it does not need) and add it to each list it has something for. The compiler and the lint find what is missing: a new event type without a case for its sound and its effect, or without a name in its table, does not pass.

**What stays outside the folder.** Its assets are under `assets/` like all the game's, its tests in `tests/`, its page in these docs. A shared table may name a feature's row by its id, as the raids name the mine's monsters (`data/waves.ts`), and a shared area may have an exit into a feature's (the town's, to the mountain).

**Rules** (`tests/layers.ts` checks them). A feature's `rules/` and `content.ts` keep the rules' layer: nothing from the engine, the scenes or the dev tools. Its look imports no dev tools. The rest of the game reaches a feature only through the six lists, and no feature reaches into another's folder. Only the dev tools import `tools.ts`, and a player build that holds any dev code fails (`scripts/devOnly.ts`, see [Build and publish](build.md)).
