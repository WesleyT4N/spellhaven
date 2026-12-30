# Monsters

`src/game/monsters.ts` and the table `src/game/data/monsters.ts`. A monster is an actor on the `wild` team with a brain kept beside it in `world.monsters.brains[id]`: its home, its target, where its hit is aimed, and any knockback still playing out. `stepMonsters` runs each living monster in the mage's area through one state machine. Its parts are in `src/game/monsters/`: `thinking.ts` has a function for each state below, `walking.ts` and `strikes.ts` are how it gets about and what its attacks do, and `state.ts` is what is saved.

```mermaid
stateDiagram-v2
  [*] --> idle
  idle --> notice: a target comes within its notice distance, or it is hit (monster-noticed)
  notice --> approach: after 18 steps
  approach --> windup: target within range (monster-windup)
  approach --> idle: target dead, too far, or too far from home
  windup --> strike: after the row's windup steps (monster-strike)
  strike --> recover: after the row's strike steps
  recover --> approach: after the row's recover steps
  windup --> stagger: a hit at or above its poise
  strike --> stagger: a hit at or above its poise
  approach --> stagger: a hit at or above its poise
  stagger --> approach: after 16 steps
```

The wind-up is the warning that makes a hit fair. The monster stops, and where the hit will land is fixed at that moment in `brain.aim`, so the mage can walk out of it or gamble on finishing a cast. A property test checks that no monster hit ever lands without a full wind-up first. Idle monsters away from home walk back to it.

| Monster | Behavior | Its strike | Weak to | Resists | Numbers (placeholders) |
| --- | --- | --- | --- | --- | --- |
| Bramble Imp | `chaser`: runs at its target faster than the mage walks | A lunge along the direction it aimed, hitting the first one it reaches | fire (decided) | earth | 24 HP, 6 damage, wind-up 20 steps |
| Capling | `spitter`: stays at range and backs off when its target comes close | Lobs a glob (`world.monsters.spits`) at the spot its target stood on; it lands up to 70 steps later and hurts whoever is within 18 pixels | wind (decided) | water | 20 HP, 8 damage, wind-up 36 steps |
| Lantern Shade | `brute`: slow | Slams the ground just in front of it; everyone within 34 pixels is hit | water (decided) | fire | 40 HP, 18 damage, wind-up 48 steps |
| Shell Crab | `chaser` with a hard shell (`shell`): slower than the mage walks, and nothing hurts or shoves it until it opens up to attack | A pinch along the direction it aimed, the same lunge as the Imp's | earth (Claude's pick, not reviewed; it only counts while the shell is open) | water, fire | 24 HP, 7 damage, wind-up 34 steps, recover 150 (two and a half seconds open after its pinch: Wes asked for a longer opening); drops a seashell 3 times in 4 |
| Rubble Mite | `chaser`, in packs (see [The mine](mine.md)) | A lunge | wind | fire, earth | 18 HP, 6 damage, wind-up 22 steps |
| Drip Slime | `spitter` | Spits water at a spot, like the Capling's glob | fire | water | 26 HP, 7 damage, wind-up 40 steps |
| Dusk Moth | `chaser` that `flies`: passes over raised barriers and pillars until it is Wet | A diving lunge | water | wind | 16 HP, 5 damage, wind-up 24 steps, poise 0 |
| Bark Ram | `chaser`, slow and tough, `siege: 2` | A charge; its hits on a barrier, a pillar or the inn's door do twice their damage | fire | wind, earth | 56 HP, 12 damage, wind-up 40 steps |
| Balm Toad | `mender`: keeps back like a spitter and hurts nobody | A croak that gives `mends` (10) HP back to every other living monster within 90 pixels | earth | water | 30 HP, wind-up 44 steps |
| Briar Mother (boss) | `brute`, with two moves | `slam`: the ground in front of her, everyone within 46 pixels. `call`: two Bramble Imps rise beside her | fire | earth, water, wind | 340 HP, slam 18 damage, order slam, call, slam, slam |
| Slag Golem (boss) | `brute`, with two moves | `stomp`: everyone within 50 pixels. `hurl`: a boulder from up to 190 pixels away that lands like a glob and hurts whoever is within 30 | water | fire, earth | 440 HP, stomp 22 and boulder 16 damage, order hurl, stomp, hurl, hurl, stomp |

- Every hit goes through `landEffect` with the row's tag and damage, the same as a spell, so it can hurt villagers as well as the mage.
- Each monster has one weak element (the row's `weak`) and one or more it resists (`resists`), never the same one; the mage queen alone has neither (`weak: null`), and no pip. `landEffect` multiplies the damage of an effect with the weak tag by `WEAK_DAMAGE` (2) and of a resisted tag by `RESIST_DAMAGE` (0.5), whoever landed it (a spell, a trap), and marks the `actor-hurt` and `hit` events `weak` or `resisted`; a spell of the weak element bites even where it does no damage of its own (see [Spells and the effect pipeline](spells.md)). The amount sets the hit tier, so a weak hit is often a bigger one. Decided by Wes (2026-12-19): weak is double and resisted half. Which monster resists what is Claude's pick, chosen so that no one element answers a whole raid; fire, the plain choice, is resisted by four of them.
- Monsters walk straight at their target with `moveActor` and slide along whatever is in the way. There is no path finding.
- A hit knocks a monster back (more for a harder hit, less for a heavy monster) through `moveActor`, so it never ends up inside anything. A hit at or above the row's `poise` also staggers it and cancels its wind-up (and a boss's move, so it picks again): a fireball interrupts an Imp or a Capling, not a Lantern Shade. The Dusk Moth's poise is 0, so any hit staggers it. A boss is knocked back by hits but never pushed by a spell's `push`.
- Decided by Wes (2026-12-14): monsters drop materials by chance. A monster that dies rolls each of its row's drops on its own with the World's random numbers, so it can leave nothing, and spills what it rolled on the ground where it died (see [Drops](drops.md)); a drop may give more than one (`count`): the bosses drop several of each of theirs every time. A row's first drop is its own material and comes most of the time; the rest are a bonus now and then. Bramble Imp: a thorn at 0.85 and a herb at 0.5. Capling: a redcap at 0.75 and a herb at 0.25. Lantern Shade: ore at 0.75 and a redcap at 0.3. The chances are tuning.
- A monster of the defense night has `march` set on its brain and follows different rules while it has nobody to fight: see [The defense night](defense-night.md). A `slow` effect (the frost ward) sets `brain.slow`, and a slowed monster walks at 45% speed until it runs out.
- `spawnMonster(world, area, row, id, x, y, hpTimes)` adds one during play (the defense night's waves use it, and a boss's call); `hpTimes` scales its health (a raid's boss at half on the first night, or grown on a later one). A boss gets its row's `boss.feet` and its bigger `body`. `world.monsters.calm = true` (or `calm` in a script) makes them all stand still, for tests of other things.
- The town is safe by day: `town.spawns` is empty, so no monster lives there, and the only monsters ever in the town are the defense night's (`night:N`, and `night:N:cK` for the imps a boss calls), which the night walks in from the gates and takes off the map when it ends (see [The defense night](defense-night.md)). A property test checks it for every day, hour and run of presses. The hill and the tower room have none either; the beach has its three Shell Crabs.
- Where the forest's monsters start is a stand-in: eight spawns, three in the far clearing (`far-1` to `far-3`: an Imp, a Capling and a Shade) with a second Shade south of it (`far-4`), two in the south grove (`grove-1`, an Imp, and `grove-2`, a Capling), and one each in the clearings nearer the town (`north-1`, an Imp, and `west-1`, a Capling). Which appear where, and on which days, is not decided.
- The forest and the beach stay wild: a spawn marked `returns` (`Spawn.returns` in `area.ts`) puts its monster back the morning after it was beaten. `stepMonsters` calls `returnMonsters` first on a step whose events hold `day-started`, and it adds one only where that spawn's monster is not already on the map. Every forest spawn and every beach spawn is marked, and they are the only spawns that name a monster.

**The shell.** The Shell Crab lives on the beach and comes on the defense night with the `deep` and `dusk` raids. While it stands, notices or walks up (`idle`, `notice`, `approach`) it is tucked in its shell, and `shelled` in `effects.ts` makes `landEffect` turn away every hit and shove from the other side with `hit-blocked` (see [Spells and the effect pipeline](spells.md)). It can be hurt only from its wind-up to the end of its recovery, and while a hit has staggered it, so the fight is waiting for the wind-up and hitting back. On screen it unfolds during the wind-up, slumps dazed while it rests after its pinch, and stars circle its head while it rests open and while it is staggered (see the drawing notes below). A blocked hit hurts nothing, but at the end of `stepMonsters` it still tells a monster with no target who threw it: the thrower becomes its target, an idle one starts noticing, and `monster-noticed` is reported. The hard shell was Wes's pick; the name, the numbers and when it is open are Claude's and not reviewed.

```mermaid
stateDiagram-v2
  state "Tucked in: idle, notice, approach<br/>hits and shoves bounce off (hit-blocked)" as shut
  state "Open: windup, strike, recover, stagger<br/>hurt and shoved like any monster" as open
  [*] --> shut
  shut --> shut: a blocked hit (it notices the thrower)
  shut --> open: target within range (monster-windup)
  open --> shut: recovered or stagger over (back to approach)
```

Drawing is in `src/scenes/monsterView.ts`. Every action has its own strip of frames, described by `assets/monsters/<id>/<id>.json` (the same shape as the mage's sheet), and the clip shown follows the monster's state:

| State | Clip | How it plays |
| --- | --- | --- |
| `idle`, `notice`, the end of `recover` | `idle` | Loops. Noticing adds a small hop under the "!" |
| `approach`, and `idle` while walking home | `walk` | Loops |
| `windup` | `windup` | Once, spread over that monster's whole wind-up. On top of it the monster turns steadily redder until it strikes (`WARN_GLOW`: the kit's `hp` red laid over the sprite, from 0.15 to 0.65 strong, through `HitFeelView.actor`). Nothing shakes or blinks; the white hit flash still wins on a step it was just struck. Wes picked the steady glow; the strengths are Claude's |
| `strike`, then into `recover` | `attack` | Once, from the strike on |
| `stagger` | `hurt` | Once, over the stagger |
| A shelled monster (the Shell Crab, which has these two strips) standing in `idle` or `notice` | `tuck` | Once, folding into its shell, then held on its last frame; in `notice` it shows that last frame from the start |
| A shelled monster moving (`approach`, and `idle` while walking home) | `scuttle` | Loops: shuffling along shut |
| A shelled monster with a `dazed` strip (the Shell Crab) in `recover`, once the attack clip has run out | `dazed` | Loops: slumped with its pincers on the sand, the opening to hit it. It shows this in place of `idle`, since it can still be hurt |
| A monster with a `doused` strip (the Lantern Shade) while it is Wet, in place of `idle` and `walk` | `doused` | Plays into its droop, then loops the drooping frames (from the clip's `from`): eyes shut, lantern dark. Its light in the stage is out too (`WorldStage.drawActor`) |
| A boss in `windup` and `strike` | `<move>-windup`, `<move>-attack` | A boss's sheet has no `windup` or `attack`: each of its moves has its own pair, picked by the move it is making (`slam-windup`, `stomp-attack` and so on) |
| A flier with a `soaked` strip (the Dusk Moth) while it is Wet, in place of `idle` and `walk` | `soaked` | Loops: walking along the ground with wet wings |
| A monster its feature steps itself (`own`: the mage queen) | The clip named by its state | Played through once, then round again from the clip's `from`. A clip `death` with `after` first shows another clip for so many steps: the queen kneels while her stones crack |
| (removed from the World) | `death` | Once, by the scene: `remainsFromEvents` notes each `actor-died`, `drawRemains` plays the clip where it fell, then a dust puff and a fade. Like effects, these are never saved |

Standing is the only clip shared between states, since noticing and catching its breath are both just standing. The Shell Crab's `windup` strip begins with its tuck played backwards, so the wind-up shows it unfolding out of the shell, the sign that it can now be hurt. After an attack it rests in its `dazed` strip rather than standing, so it looks different whenever it can be hurt; Wes asked for that, and the rule in [CLAUDE.md](../../CLAUDE.md) that a sprite shows each state with its own animation where it can. Its `idle` and `walk` strips are cut too but are not shown in play while it has `dazed`, `tuck` and `scuttle`; the asset lab still lists them. While it is open after its pinch (`recover`) or staggered, stars circle above its head (`open-stars` in `effects.json`, drawn `STARS_UP`, 40 pixels, above its feet), the sign that it can be hurt: in `recover` three, then two, then one as its rest runs out, and three in `stagger`. Nothing extra shows during its wind-up, where it can also be hurt; the red glow shows then. The circling stars were Wes's pick. Monsters face south only for now. A slam or a glob also gets a warning ring on the ground at `brain.aim`, the ring nearest its radius (`ringFor`: `warn-ring-small`, `-mid`, `-large`, or `-boss` for a boss's slam or stomp), and a glob in the air is drawn on an arc over its shadow; a boss's boulder is the toon effect `boulder`, thrown from higher on a higher arc. Once a monster is up and about (not idle, or hurt, or marching), the pip of the element it is weak to shows over its head (`elementPip`, the kit's `pip_fire` and so on), beside its small health bar once it is hurt; a flier's sits higher while it flies. A boss has neither over its head: they are on the night's panel.

**Raiders.** Three monsters are made for the defense night and live nowhere else, each with one trick there (`tests/raiders.ts` plays each alone):

- **Fliers** (`flies`, the Dusk Moth). `flying(world, a)` is true for a flier unless it is Wet, so a soaking grounds it until it dries; one soaked while over a wall stays up until it is clear of it, so it is never set down inside one. While it flies, every move it makes leaves raised barriers and wall pillars out of what is in its way (`inWay`), and on the march it takes the field with no barriers in it (`marchOn(..., over)`, see [The defense night](defense-night.md)), so walls do not stop it and it never stops to break one. It never passes through the inn's door.
- **Siege** (`siege`, the Bark Ram). `strikeAt` multiplies its damage by `siege` on anything of kind `obstacle`: a barrier, a pillar, the inn's door. People take its plain damage.
- **Menders** (`behavior: 'mender'`, the Balm Toad). It keeps back like a spitter. Its strike, `mendRound`, gives `mends` HP to every other living monster of its side within its `radius` (`actor-healed` for each, then `monster-mended`). With nobody to face it still winds up and croaks whenever a monster near it is hurt (`hurtNear`). Its damage is 0 and its tag `heal`.

**Monsters that are not stepped here.** A row marked `own` belongs to a feature that steps it itself: `stepMonsters` neither thinks for it nor knocks it back. [The duel with the mage queen](the-duel.md) is the only one.

**Bosses.** A row with `boss` leads a raid (the Briar Mother, the Slag Golem). It has several attacks, its `moves`, each a full set of attack numbers (`Move`: behavior, damage, tag, range, radius, wind-up, strike, recover), and `order`, the indexes of its moves taken in turn and round again. Whenever it is free to attack and has none picked, `pickMove` sets `brain.move` to the next in its order, passing over a call it may not make; until that attack's recovery is over (or a stagger cancels it) `attackOf(row, move)` gives its row with the move's numbers in place, and everything that reads a monster's attack (the state machine, the warning ring, the dev boxes, the bot) reads it through that. `brain.made` counts its attacks. A boss chasing somebody it cannot catch for `MONSTER.chase` steps (170) takes its next move if that reaches from where it stands (the Slag Golem's hurl), and otherwise turns back to its road for a while (`blind`), so it cannot be led round the town all night. It stands its ground rather than backing off like a spitter. A boss stands on ground no bigger than an ordinary monster's (`boss.feet`, so it fits every road the march field finds; `tests/defense.ts` checks it) and is hit on a bigger `body` (`hurtBox` in `actors.ts` reads `Actor.body`). A push never moves it, and its health and marks are on the night's panel, not over its head.

- **Callers.** A move with `behavior: 'caller'` and `calls` (the Briar Mother's `call`) stands `count` of the `calls.monster` row up beside the boss at its strike (`call`), each with the id `<boss id>:c<n>`, marching like the boss on a defense night; each reports `monster-arrived` with the gate `called`, then `monster-called` lists them. `mayCall` allows a call only while the called still alive plus `count` stay within `calls.most`, and the boss's calls so far plus `count` within `calls.total`: the Briar Mother calls two at a time, at most four alive and four in all. The called are not on the night's own list (`Night.out`), so they are not in its count of kills and the night does not wait for them: once the raid's own monsters are down, any still standing run off with `monster-fled` like the rest.
- **Boulders.** A boss's spitter move (the Slag Golem's hurl) throws a glob that carries its `move`, so it lands with the move's numbers, a wider ring and a boulder's look and sound (`spit-landed` with its `radius`).

```mermaid
stateDiagram-v2
  state "Free: no move picked (brain.move absent)" as free
  state "Picked: brain.move set, attackOf gives its numbers" as picked
  [*] --> free
  free --> picked: pickMove picks the next in order<br/>(a call it may not make is passed over)
  picked --> windup: target within the move's range
  picked --> picked: chased 170 steps, a move that reaches from here
  picked --> free: chased 170 steps and none reaches,<br/>back to its road a while
  windup --> strike: monster-windup, then monster-strike (move)
  strike --> recover
  recover --> free: made + 1
  windup --> free: staggered (the move is dropped)
```
