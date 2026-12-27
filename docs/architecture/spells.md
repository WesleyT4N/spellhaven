# Spells and the effect pipeline

`src/game/spells.ts` decides what a cast does and `src/game/effects.ts` is the one way anything affects anything. A spell does not know what it is for: it lands effects on targets, and each effect carries a tag (`fire`, `water`, `earth`, `wind`, `heal`, `force`). `landEffect` always reports `effect-landed`, so a request, a prop or a sound can react to a tag reaching a target. On an actor it can also do three things. `damage` only hurts the other team and `heal` only mends the same team, which is a placeholder rule for "no friendly fire". `push` shoves an actor on the other team straight away from whoever landed the effect, in moves of at most 4 pixels through `moveActor`, so it stops at walls, water and other actors, and reports `actor-pushed`; a boss is never pushed. A monster with a hard shell (`shell` on its row, the Shell Crab) that is tucked in, which `shelled(actor)` says is so in the states `idle`, `notice` and `approach`, takes neither damage nor push from the other side: `landEffect` reports `hit-blocked` instead (once per effect that carried damage or a push) and no `actor-hurt`, so no `hit` and no hit pause follow. A slow still takes hold through the shell, and its own side can still heal it. See [Monsters](monsters.md). An effect may also carry `cut`, how deep it bites into a tree it lands on; `landEffect` does nothing with it, and [wood cutting](wood-cutting.md) reads it from `effect-landed`.

**Element damage.** Every monster row names one element it is `weak` to and a list it `resists` (see [Monsters](monsters.md)). `landEffect` works out a hit on an actor of the other side in this order. `baseDamage(effect, weak)` is the effect's own `damage`, or its `bite` when the actor is weak to the effect's element and the bite is more. The mage's own spells are then multiplied by the Power skill (`skillTimes`; the Keen eye skill adds a quarter on top where the monster is weak to them) and by what a feature adds (`dealtTimes`: the smithy of [the growing town](growing-town.md)), and a blow at the mage by the share he still takes (`takenShare`: its cottage; and the Thick cloak skill, a fifth less). A weak element multiplies that by `WEAK_DAMAGE` (2), a resisted one by `RESIST_DAMAGE` (0.5), and a Wet Lantern Shade by its `dousedTimes`. `actor-hurt` carries `weak` or `resisted` (never both: no row resists the element it is weak to), and the hit feel, the damage number and the sound follow from it. A shut shell or `invuln` still stops the whole hit.

`bite` is how the water, earth and wind parts of the mage's spells, which do little or no damage of their own, still hurt a monster weak to them: Sprinkle does nothing to an imp, but it bites a Dusk Moth. Every water, earth and wind effect of a named spell carries one: `WEAK_BITE` (8) on a single rune's spell and on the two-rune spells, `GREAT_BITE` (20) on Downpour, Overgrowth and Gale; a spell built in another shape scales its bite by the shape's `power` like its damage. Nothing else carries a bite, so a ward's or a monster's water hurts nobody by being water. Both numbers are placeholders.

```mermaid
flowchart TD
  eff["an effect lands on an actor of the other side"] --> shut{"shut in its shell,<br/>or invuln?"}
  shut -- yes --> none["no damage<br/>(hit-blocked off a shell)"]
  shut -- no --> base["baseDamage: its damage, or its bite<br/>if the actor is weak to its element and that is more"]
  base --> power["the mage's own spell:<br/>times the Power skill"]
  power --> elem{"the element against<br/>the monster's row"}
  elem -- "weak" --> w2["times WEAK_DAMAGE (2)"]
  elem -- "resists" --> r2["times RESIST_DAMAGE (0.5)"]
  elem -- "neither" --> one["times 1"]
  w2 --> dz["times dousedTimes<br/>(a Wet Lantern Shade)"]
  r2 --> dz
  one --> dz
  dz --> hurt["hurt(): actor-hurt with weak or resisted,<br/>then hit, the number, the sound"]
```

```mermaid
sequenceDiagram
  participant W as stepWorld
  participant M as stepMage
  participant P as stepSpells
  participant E as landEffect
  participant S as PlayScene
  W->>M: Intent (cast pressed)
  M-->>W: cast-start
  Note over M: beginCast picked the spell and spent its mana.<br/>He shuffles for castSteps
  M-->>W: cast-end
  W->>P: this step's events
  P-->>W: spell-cast (and spell-discovered the first time)
  P->>E: spray and ring land at once
  loop every step
    P->>P: shots move
    P->>E: a shot that meets an actor or solid prop lands<br/>(it flies over its own side's obstacles)
  end
  E-->>W: effect-landed, actor-hurt, actor-healed, actor-died, actor-pushed,<br/>or hit-blocked off a shell
  W-->>S: all events
  S->>S: spellFx.ts starts the spell's particles
```

A spell has one of three shapes (`Shape` in `data/spells.ts`); a bolt flies as a shot, kept in `world.spells.shots` until it lands:

| Shape | Reaches |
| --- | --- |
| `bolt` | Flies the way the caster faces, or straight at the nearest foe within 30 degrees of that and within its range (`aimShot`); lands on the first actor or prop (its hit box, see [Areas](areas.md)), or bursts at the end of its range. It flies over obstacles of its caster's own side (the mage's raised barriers, the inn's door) and lands on the other side's (a request's fallen tree is `wild`) |
| `spray` | A circle in front of the caster; lands on every actor whose hurt box it touches, every prop in it and the tile at its centre |
| `ring` | The caster, every actor whose hurt box is within its radius and every prop within its radius |

**How far each shape reaches.** The numbers are in `data/spells.ts`: `BOLT`, `SPRAY`, `RING` and `WALL` give each shape's reach for one rune, the same rune twice and two different runes, and a named spell takes them too unless its row has a reach of its own (Gust, Gale, Steam, Magma, Heal and Mist do). Spells that share one share the same object, so changing it changes them all. They are Claude's picks, wide enough that a spray in front of the mage and a ring round him catch more than the monster next to him, and are meant to be tuned by playing: the test ground's [Spell reach panel](asset-lab.md#spell-reach) changes them while the game runs. A wall's length is a whole number of `PILLAR_GAP`, or its last gap lets a monster see through.

For a spray or a ring, `spell-cast` also carries `at`: the middle of the circle (for a spray, `dist` pixels in front of the caster, or toward his locked target) and its radius, for whatever reads the ground under a spell; today that is [the garden](garden.md). A bolt carries none: its shot lands where it bursts.

**Aim assist.** The mage faces one of eight ways and a monster is rarely dead on one of them, so `aimShot` in `spells.ts` picks the way a shot leaves: at the nearest living actor of the other side that is within `AIM_CONE` (30 degrees, just past half the 45 between two facings) of the caster's facing and within the shot's range, and when there is none, at the nearest prop with a `hit` box (Wick's lantern) inside the same cone and range, so a spell meant for a thing finds it as one meant for a foe does. With neither it flies the way he faces. It never bends toward his own side, and a foe always comes before a prop. The mage himself does not turn, and nothing on screen marks the target. Sprays and rings are not aimed.

**Under an aim lock** (see [Actors and the mage](mage.md)) the mage's spells go at his target instead: a shot leaves straight at it whatever the angle or distance, and a spray's circle is laid `dist` pixels toward it, not just along the nearest of his eight facings. Rings are centred on him as always.

The fourteen named spells are rows of `data/spells.ts`, one for every combination, each in its own shape. Decided: the same rune twice is an empowered version of that rune's spell, and Gust's cut of 1 and Gale's of 3 (three casts and one to fell a tree). Every other name and number is a placeholder:

| Runes | Spell | Shape | Lands |
| --- | --- | --- | --- |
| fire | Fireball | bolt | `fire`, 10 damage |
| water | Sprinkle | spray | `water`, bite 8 |
| earth | Sprout | spray | `earth`, bite 8 |
| wind | Gust | spray | `wind`, 2 damage, push 28, cut 1, bite 8 |
| fire + fire | Great Fireball | bolt, faster and further | `fire`, 24 damage |
| water + water | Downpour | spray, wide | `water`, bite 20 |
| earth + earth | Overgrowth | spray, wide | `earth`, bite 20 |
| wind + wind | Gale | spray, wide | `wind`, 5 damage, push 60, cut 3, bite 20 |
| fire + water | Steam | ring | `fire`, 8 damage; `water`, bite 8 |
| fire + earth | Magma | bolt, slow and short | `fire`, 18 damage; `earth`, push 8, bite 8 |
| fire + wind | Flame Gust | spray | `fire`, 9 damage; `wind`, push 16, cut 1, bite 8 |
| water + earth | Heal | ring | `heal`, 15 HP |
| water + wind | Mist | ring, wide | `water`, bite 8; `wind`, cut 1, bite 8 |
| earth + wind | Sandstorm | ring | `earth`, 5 damage, bite 8; `wind`, push 32, cut 1, bite 8 |

**The spell grammar.** Decided (Wes, 2026-12-18): a spell is its elements (one or two runes) and a shape, chosen at each cast (design: the Claude Doc [Spellhaven: Spell crafting](https://claude.ai/artifact/SKyWvzXzeGYY8869muDgiD)). `data/spells.ts` holds that grammar, and the shape keys (see [Runes and the grimoire](runes.md)) cast it. `spellFor(runes, shape?)` gives the spell for any combination in any shape: with no shape, or the named spell's own, the named row itself; with another, a row built from the named one by `reshape` and kept, so the same parts always give the same row. A built spell's id is the named one's and the shape (`steam:bolt`), its name the combination's `word` and the shape's name (Steam Bolt), and it lands the same tags, pushes and cuts. `SHAPES` says how it scales: mana and cast time by the ratio of the two shapes' `mana` and `cast`, damage, bite and healing by their `power` (a wider shape hits each target softer), and its reach is the shape's `reach` for one rune, the same rune twice or two different ones. `findSpell(id)` and `spellRow(id)` read either kind of id, so everything that is handed a spell id (the cast, a shot, the garden, sound) works with built spells. `everySpell()` lists every combination in every shape. The shape numbers are placeholders.

**Walls.** A spell in the Wall shape (`{ kind: 'wall', dist, len }`) rises as a line `len` long across the caster's aim, its middle `dist` in front of him (`raiseWall` in `spells.ts`). It lands its effects once on every actor and prop within `WALL_REACH` of that line and on the tiles under it, the way a spray lands on its patch, so a wind wall shoves monsters off the line first. Then a pillar stands every `PILLAR_GAP` pixels along the line wherever one has room (`canStand`), as an obstacle actor on the caster's side: its row is `spell-wall:<spell id>` (`isPillar` and `pillarSpell` in `actors.ts`), its feet `PILLAR_FEET` and its HP `PILLAR_HP`. A pillar blocks walkers as any obstacle does, a monster's blows can knock it down, and shots of the caster's side fly over it as they fly over his barriers. `isDefenseActor` leaves pillars out, so the defense night never counts, draws or clears them; but the march's flow field counts a pillar of the town's side as it counts a raised barrier (see [The defense night](defense-night.md)), so a wall in the town holds up the monsters of the night. `stepWalls` counts each pillar's `t` up in every area, not only his, and after `WALL_STEPS` (4 s) sets its HP to 0 and reports `wall-fell`; the end of the step sweeps it away. `wall-raised` lists the pillars that rose. On the beach an Earth wall in the tide's way sets as a sandbank instead and stands until the sea goes back out ([The tide](tide.md)). All the numbers are placeholders.

```mermaid
flowchart LR
  runes["runes<br/>(fire, water)"] --> sf["spellFor(runes, shape)"]
  shape["shape<br/>(bolt, spray, ring, wall)"] --> sf
  sf --> own{"no shape, or the<br/>named spell's own?"}
  own -- yes --> named["the named row<br/>(Steam)"]
  own -- no --> re["reshape: scaled by SHAPES,<br/>kept by id (steam:bolt)"]
```

## Spell effects

Effects on screen are looks, not rules. The spells' effects, and the world's flames, smoke, sparks, drips and puffs, are particles: small low-poly 3D shapes (sparks, embers, tongues of flame, drops, puffs, rocks, leaves, crosses) with flat cel shading and an ink shell, and a few flat bits (stars, hearts, runes, rings and pools on the ground, ribbon trails), and see-through domes (a barrier's). No sprite or sheet has a flame or smoke drawn in. `ParticleFx` (`src/scenes/particleFx.ts`) belongs to `WorldLooks` (`src/scenes/worldLooks.ts`), what the play scene keeps beside the World, and starts plays of emitters three ways:

- **Spells.** It reads each step's events and starts the spell's play from `recipeFor` (`spellBuilder.ts`), and each step it starts the trail of any new shot in `world.spells.shots`. A named spell plays its own recipe from `spellRecipes.ts`. A spell cast in another shape gets a recipe built from its parts and kept: the shape's emitters for each element (a bolt's trail and hit, a spray's stream and splash, a ring's burst at the feet, a wall's rise along its line and a stamp at his feet; fire as embers, water as drops, earth as rocks, wind as puffs), bigger for the same rune twice and smaller each for two different ones, which add a blend of their own where the spell lands (steam for fire and water, magma drops for fire and earth, fire streaks for fire and wind, healing crosses for earth and water, mist for water and wind, sand for earth and wind). A spray's or a ring's recipe is written for one reach (`drawn` on a named row, `DRAWN` in the builder) and `fitted` to the one its spell has now: what lands in the patch spreads as much wider, what is thrown goes as much further, and more particles and bigger puffs fill it, up to twice as many. A wall gets more of them the longer it is, up to the same limit. `recipeFor` lays a recipe out again when its spell's reach has changed, so a reach is tuned in one place.
- **Bursts.** `burst(name, x, y, h)` plays one of `BURSTS` (`worldRecipes.ts`) once where something happened: hit sparks and flashes (`hitFeelView.ts`), the fizzle's puff, a mend, crumbs and hearts as he eats or drinks (`worldFx.ts`), the defenses going off and a barrier's dome going out (`defenseView.ts`), a monster's last puff (`monsterView.ts`), wood chips and leaves (`features/timber/`), a request cleared off the map.
- **Steady effects.** `hold(key, name, x, y, h)` keeps one of `STEADY` going at a spot for as long as it is asked again each step: a held play has a lease (`HOLD_LEASE`, a quarter of a second) that each `hold` renews, and moves to the new spot. Before stepping the sim, `WorldLooks.holdSteady` holds what burns, smokes or drips on the props of the area (`propFx.ts`, by the sprite each prop shows, so the cold hearth has no fire and the banked forge only low flames), the cauldron's bubbles or glint (`brewFx`), frost on each slowed monster (`slowedFx`), the mud round each frost ward whose ground is mud (`moatFx`), each lasting state on whoever holds it (`statesFx`, see [Lasting states and reactions](states.md)), each glob in the air (`spitFx`) and each standing pillar of a wall spell (`ParticleFx.pillars`, which holds the look `pillarLook` in `spellBuilder.ts` builds from the spell's elements: a column of flame, a fountain, three stacked stones or a whirlwind, and with it `sandbank` on a pillar set as a bank against the tide; `wall-fell` plays its fall where it stood, and `wall-banked` plays `bank-set`). A pillar has no sprite: the stage draws nothing for it but these particles. `BarrierView.step` holds each barrier's rune ring or dome, later in the same step (see [The defense night](defense-night.md)). They are held from the step, not the draw, so they also run when the dev tools step the game without drawing.

Then it steps `Particles` (`particles.ts`) one sixtieth of a second.

```mermaid
flowchart LR
  ev["events: cast-start, spell-cast, shot-burst, wall-fell, wall-banked"] --> sfx["ParticleFx.onEvents<br/>particleFx.ts"]
  shots["world.spells.shots<br/>(new shots each step)"] --> sfxs["ParticleFx.step"]
  rec["spellRecipes.ts<br/>CAST and a recipe per named spell"] --> build["recipeFor (spellBuilder.ts)<br/>a named recipe, or one built<br/>from shape and elements"] --> sfx
  views["hitFeelView, worldFx, defenseView,<br/>monsterView, the features"] --> burst["ParticleFx.burst<br/>BURSTS (worldRecipes.ts)"]
  hold["WorldLooks.holdSteady: propFx.ts, brewFx,<br/>slowedFx, moatFx, statesFx, spitFx, pillars,<br/>BarrierView.step"] --> held["ParticleFx.hold<br/>STEADY (worldRecipes.ts)<br/>renews a lease each step"]
  sfx --> sim["Particles.start: a play<br/>(emitters, anchors, the way it faces)"]
  sfxs --> sim
  burst --> sim
  held --> sim
  sim --> step["Particles.step: spawn, move, ride anchors,<br/>bounce or splash at the ground, age out,<br/>end a held play whose lease ran out"]
  step --> draw["ParticleFx.draw: each particle's look at its age"]
  draw --> toon["HdView.toon: ToonFx (engine/toonFx.ts)<br/>instanced meshes + ink shells, flats, trails, ground rings, domes"]
  draw --> light["HdView.light: a light where a particle glows"]
```

- **Where a play stands.** An emitter names its anchor (`at`): the caster's `feet`, his `staff` (the tip itself while he charges; once the spell goes off, `STAFF` in `spellRecipes.ts`, a point ahead of him it leaves from), the `target` middle of a spray, a `shot` in flight, or the `hit` where a shot burst. A cast's play (`CAST`, the rune circle on the ground and the glow on the staff, started at `cast-start`) is anchored on the mage, the glow, a small blue flame, on the tip of his staff in the frame that shows (`staffTip` in `characterView.ts`, from the places in `mage.json`; `onMage` keeps it there and in front of him on a slope, where the stage lifts a particle by the ground under it and his picture by the ground at his feet), rides along as he moves (`carry`, `follow`) and goes as soon as he is no longer casting. A spell's own play is fixed where it went off, turned to the way he faced (emitters are written facing east). A shot's play follows its shot by object, and ends when the shot is gone from the list. Every world effect plays at its `hit` anchor; a held one's anchor moves with each `hold`, and a `follow` particle (the frost ring, the glob itself) rides it.
- **Where on a prop.** `propFx.ts` gives each effect's spot from the prop's base point, east, south and up, read off its sprite or model: on an upright card, a pixel (sx, sy) is `onCard` (one pixel in front of the card, as high as the pixel is above the foot). A fire sits far enough in front of its model's faces that no tongue starts inside them.
- **The sim.** Each particle is plain numbers: place, speed, drag, gravity, what it does at the ground (die, bounce, splash, stop), size from start to end, a colour ramp from the Inkwell palette (`RAMPS`), a glow, and some ways of moving other than flying free (an orbit, a coil, a helix). `look` gives its size, colour and alpha at its age. The sim has its own seeded random numbers, never the World's, and nothing of it is saved; `WorldLooks` clears it where it clears the effect sheets (waking, changing area, ending a day, resting).
- **The draw.** `ToonFx` keeps one instanced mesh per shape and an ink copy of it a little larger (`HULL`, 1.5 map pixels) drawn from the inside in ink colour, so each shape gets an outline like the rest of the stage. The two meshes share one list of numbers, written and sent to the graphics card once a frame, and a trail's ink and colour do the same. A tongue of flame is a seven-sided teardrop that stands up, leans the way it drifts and flickers taller and shorter; overlapping tongues merge under one ink line. Its scene stands in map space through the stage's `STRETCH`. `Diorama.end` draws it into the scene target after the soft copies, before the final pass, so the particles get the stage's ink but are not bloomed; what glows lights the ground through the stage's own lights instead (`HdView.light`). The soft copy has no particles in it, so each solid toon pixel leaves the scene's alpha at 0 (everything else leaves 1), and the final pass keeps those pixels sharp: otherwise an effect where the picture is out of focus (smoke off the tower's chimney, at the top of the screen) would be swapped for the blurred copy and vanish.
- **Domes.** A particle of kind `dome` grows from radius `r[0]` to `r[1]` like a ring and is drawn by `ToonFx.dome(x, y, h, radius, r, g, b, a, glow, time, tall)`: an instanced see-through half ball standing on the ground (made taller by the particle's `stretch`, as the inn's shield is), with premultiplied alpha and no depth write, drawn after the other toon shapes. It is shaded in flat steps: a faint skin, a brighter rim where it turns away from the eye, a bright foot, and a sheen sliding up it.
- Effect sheets (`src/game/fx.ts`, drawn by `worldFx.ts`) are left only for marks and rings: the warning rings and a glob's shadow, the monster's notice mark, the aim lock's ring and the Shell Crab's circling stars (`assets/fx/effects.json`). `src/game/fx.ts` holds their frame maths so it can be tested in Node. The list belongs to `WorldLooks`.
- **In the asset lab.** The test ground's list has every burst and steady effect under Effects (`fx:<name>`): a burst plays every 1.5 seconds beside the mage, a steady one is held there.
