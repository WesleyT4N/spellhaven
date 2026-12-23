# Levels and the skill tree

`src/game/progress.ts` counts levels, `src/game/skills.ts` keeps the tree, and `src/game/data/skills.ts` is its table. XP fills a bar. Each full bar is a level, and each level after the first is one skill point. A skill costs one to three points. The skills stand on three branches, Magic, Fighting and Town life, and the first of each branch is open from the start. The staff's second rune slot, Twin runes, is the last skill down Magic.

Decided by Wes on cards: a point for each level, the three branches, the second slot as a later skill for the middle of the game (2026-12-23; it was the tree's first until then), a slow tree (every skill can still be learned, after about four weeks of game days) in which the stronger skills cost more, and many skills. The skills, their numbers and costs and the level sizes are placeholders.

Each branch has the same shape: one skill, then two sides of two skills each, then one skill at its foot that either side opens. Magic has one more below that, Twin runes. The shortest way to it costs 11 points, which is 307 XP: the first week pays about 240, so it comes in the second week at the soonest, and later for a mage who spends on the other branches too.

```mermaid
flowchart TD
  quick["Quick casting (1)"]
  sturdy["Sturdy (1)"]
  thumb["Green thumb (1)"]
  quick --> thrift["Thrift (2)"] --> words["Walking words (2)"] --> freeM["Free magic (3)"]
  quick --> well["Deep well (2)"] --> spring["Fresh spring (2)"] --> freeM
  freeM --> twin["Twin runes (3)"]
  sturdy --> nimble["Nimble (2)"] --> power["Power (2)"] --> breath["Second breath (3)"]
  sturdy --> cloak["Thick cloak (2)"] --> keen["Keen eye (2)"] --> breath
  thumb --> wood["Woodcraft (2)"] --> neighbour["Good neighbour (2)"] --> friend["Dear friend (3)"]
  thumb --> rock["Rock reader (2)"] --> haggler["Haggler (2)"] --> friend
```

```mermaid
flowchart TD
  grant["grant(): XP from a request, a daily job,<br/>a first cast, a defense night"] --> lvl{"levelOf(xp) went up?"}
  lvl -- yes --> up["level-up (level, points)<br/>toast, sound"]
  menu["the grimoire's Skills page<br/>(opens there with points to spend)"] -- "act: learn" --> learn["learn() in skills.ts<br/>via stepTower"]
  learn --> block{"learnBlock"}
  block -- "unknown, done, locked, points" --> no["act-refused"]
  block -- "null" --> yes["spent + its cost, the skill added,<br/>more health or mana at once,<br/>skill-learned (skill, points)"]
  yes --> read["each system reads its own number<br/>through skillTimes, skillMore,<br/>manaCost, castTime, nextFree and the rest"]
```

- **Levels.** `levelOf(xp)` is worked out from the XP total, never stored. `levelCost` is the XP from one level to the next: 12 for level 2, which casting each of the four runes by itself once pays for, then 25, then 30 for every level after. The top level, `MAX_LEVEL`, has a point for every skill in the table. `levelFill` is how far through the level the bar is (full at the top). `grant()` reports `level-up` when a reward moves the level, once for a reward that crosses several. XP set by hand (the dev script's `xp`) moves the level without the event. The test player's first week makes about 240 XP, which is eight points.
- **Points.** `world.progress.spent` counts points spent; `skillPoints` is the level less one, less those spent, never below zero. `world.progress.skills` lists the skills learned, in order. A skill given free (`giveSkill`: a plain world's Twin runes, the asset lab's test ground) costs no point.
- **Learning.** The `learn` act (`Intent.act`, carried out by `stepTower` like the store's trades) spends the skill's `cost`. `learnBlock` says why not: `unknown`, `done` (learned already), `locked` (none of the skills in its `needs` is learned; any one of them is enough) or `points` (it costs more than he has). A skill's health or mana is added at once, and to the bar as well as its top.
- **What the skills change.** Each system asks `skills.ts` for its own number, so none knows which skill gives it. `skillTimes(world, key)` multiplies what the learned skills give, `skillMore` adds it up:

| Skill | What it does | Where it is read |
| --- | --- | --- |
| Twin runes | Two rune slots | `runeSlots` |
| Quick casting, Thrift | A cast takes a quarter less time; costs a quarter less mana | `castTime`, `manaCost` |
| Deep well, Sturdy | 20 more mana; 20 more health | `giveSkill`, as it is learned |
| Walking words | He walks 1.75 times as fast while he casts (still slower than a walk) | `castWalk` in `mage.ts` |
| Fresh spring | A point of mana comes back in three quarters of the time | `regenMana`'s steps in `mage.ts` |
| Free magic | Every fifth spell costs no mana, counted from when he learned it (`progress.casts`) | `nextFree` and `countCast`, in `beginCast` |
| Nimble | Half the rest after a dodge | the mage's step |
| Thick cloak | A blow at him does a fifth less | `landEffect` |
| Power, Keen eye | His spells do a quarter more; and a quarter more again to a monster weak to their element | `landEffect` |
| Second breath | Once a day (`progress.breathDay`), a knockout leaves him standing with 40 percent of his health, and nothing hurts him for `BREATH_SAFE` steps | `catchBreath`, called in `landEffect` and as fire burns him (`stepStates`), before anything reads that he fell |
| Green thumb, Woodcraft, Rock reader | One more crop from a harvest, wood from a tree, stone, ore or crystal from a rock | the garden, timber and the mine |
| Good neighbour, Haggler | A request pays half again in gold; the store pays a quarter more | `requests.ts`, `sellPrice` |
| Dear friend | Friendship he earns grows half again as fast; what he loses is not changed | `addFriendship` |

- **The Skills page.** The grimoire is a book with two pages, Spells and Skills, with a tab for each, the mage's level and the points he has to spend (a number by a gold stone) at its head, and an X that shuts it. The craft key, a tap on a tab, or left from the tree's left edge turns the page; on the Spells page right turns it too. Up and down go to the nearest skill of the next tier on the branch, left and right along a tier, and confirm or the Learn button learns the chosen one. The page opens with the first skill of Magic chosen.
  - A learned skill is a lit tile with a green check at its corner, and a thick wooden path joins it to each learned skill above and below it (Wes's pick, in place of a thin yellow line). A skill he can learn next is a dark tile with its icon dimmed, dimmer still while he has too few points. One still out of reach is a faded outline of its icon. Dotted lines show the ways not walked yet.
  - The gold stones under a skill, and on the Learn button, are the points it costs. The button is faded while the skill cannot be learned, and a green check stands in its place once it is.
  - When a skill is learned, its path grows from the skills above it before its tile lights (`GROW_MS`). The page only asks: what was learned is read back from the World.
- **On the HUD.** The XP bar sits under health and mana but does not look like them: it is a thin gold line (`xpBar` in `src/scenes/ui.ts`, the small `bar_frame_6` with `bar_fill_xp_2`), since it is progress and not something to keep topped up. The level number is written where the other bars have an icon. While points wait, "+N" sits by the grimoire's menu button (or its touch button). The spell's mana on a touch screen reads 0 when Free magic pays for it.
- **Second breath on screen.** `second-breath` puts "Second breath!" up, plays its sound, and runs a ring of fire out from his feet with flames and hearts rising round him (`second-breath` in `worldRecipes.ts`).
- **The bot.** The week bot spends its points at the start of each day, in a fixed order (`LEARN_ORDER` in `dev/week.ts`: the first of each branch, then down Magic to Twin runes, then the rest), and saves up when the next skill costs more than it has. The dev script's `learn <skill>` asks as the page does.
