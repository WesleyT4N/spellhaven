# Events

`src/game/events.ts` lists everything `stepWorld` can report, as one `GameEvent` union. The rules never draw or play a sound; they push events, and the scene reacts. `eventsOf(events, 'actor-hurt')` picks one type out of a step's list.

| Event | Reported when |
| --- | --- |
| `cast-start`, `cast-end` | The mage begins a cast, and when its cast time is up |
| `cast-cancelled` | A dodge cut a cast short. No `cast-end` or `spell-cast` follows |
| `spell-cast` | A spell goes off (same step as `cast-end`). A spray or a ring carries `at`: the middle of the ground it covers and its radius |
| `shot-burst` | A shot lands on something or runs out of range |
| `effect-landed` | An effect reaches an actor, a prop or a tile, whatever it then does |
| `actor-hurt`, `actor-healed`, `actor-died` | An effect changed an actor's HP. `actor-hurt` carries `weak` when it struck a monster's weak element, and `resisted` when it was of an element the monster resists (see [Monsters](monsters.md)). A hurt villager's rest each morning also reports `actor-healed`, with `rest` as its source |
| `actor-pushed` | An effect shoved an actor |
| `hit-blocked` | An effect that would hurt or shove a monster bounced off its shell (the Shell Crab while it is tucked in): nothing was hurt or shoved, and no `hit` follows |
| `rune-pressed`, `rune-locked` | A rune key added to the combination, or was pressed before its rune is unlocked |
| `rune-unlocked` | The XP total a rune needs was reached (no rune has one today) |
| `level-up` | A reward's XP moved the mage up a level, with the level and the skill points he now has |
| `skill-learned` | Skill points were spent on a skill (the second rune slot is one), with the points left |
| `second-breath` | The Second breath skill got the mage up from a knockout, with the health he has now |
| `spell-fizzled` | Cast was pressed and no cast began: no runes (`empty`), a combination that means nothing (`unknown`), or too little mana (`mana`) |
| `spell-discovered`, `spell-hinted` | The mage cast a spell for the first time; he was given a hint for one |
| `dodge-start` | The mage begins a dodge step |
| `lock-on`, `lock-off` | The aim lock took a target; it let go, because the key was pressed again, the target got too far away or left, or it died |
| `monster-noticed`, `monster-windup`, `monster-strike` | A monster sees a target, starts its warning, and strikes. A boss's wind-up and strike carry `move`, the move it is making; a slam's strike (a brute's) carries `ax`, `ay`, where it lands |
| `spit-landed` | A glob came down, on someone or not, with its `radius`: a Capling's or a Drip Slime's, or a boss's boulder (the Slag Golem's hurl) |
| `monster-mended` | A mender's croak went out (the Balm Toad), with its radius and how many monsters it mended; each of them also reports `actor-healed` |
| `monster-called` | A boss's call brought monsters to its side, with their ids; each of them also reports `monster-arrived`, with the gate `called` |
| `hit` | Once per `actor-hurt`: the same hit with its tier, its direction and the pause it caused |
| `mage-down`, `mage-woke` | The mage reached zero HP; he woke again |
| `interact` | The interact key reached an actor, a usable prop or a garden plot (a `tile` target with the use `plot`) |
| `reaction`, `state-changed`, `prop-state-changed` | An element reacted with a lasting state (on an actor, or with `prop` on a prop that catches fire); an actor's or a prop's state changed, by a reaction or by wearing off (see [Lasting states and reactions](states.md)) |
| `villager-remark` | A spell left a villager Wet or Muddy and they say their line for it over their head, with `feels`: `likes`, `dislikes` or `remarks` |
| `remembered` | Something the town will remember happened: its deed, who it was done to and where |
| `learned` | A villager came to know of a happening, and `from` where: `saw`, `found`, or who told them |
| `witnessed` | A villager who saw the mage do something says what they make of it, over their head |
| `gossip`, `gossip-reply` | One villager told another a piece of news in these words, over their head; what the other said to it |
| `talk` | A villager says a line to the mage (same step as the `interact` that reached them). When the line is about a request it carries `request` and `about`: `ask`, `remind`, `thanks` or `sorry` |
| `request-opened` | A request became available on a new day (the ones of day 1 open silently with the World) |
| `request-taken` | The mage took a request: from the board, by being asked in talk, or by starting on it |
| `quest-tracked` | The quest tracker follows this request now, or (null) the story's goal again |
| `request-progress` | One of the things a request asks for moved on |
| `request-done` | A request was finished and paid (its `granted` and `friendship` events come in the same step) |
| `request-failed` | A request ended unfinished: `spoiled`, `expired`, or `closed` because its villager died |
| `request-cleared` | Something a request had put in the world (the fallen tree) was taken away again |
| `friendship` | A villager's friendship points changed |
| `area-leaving` | The mage stepped onto an exit, has walked its stairs if it has any, and the screen begins to close on him, with the area he is leaving, the one he is going to, and where he stood |
| `area-changed` | The mage arrived in another area: on the last step of a crossing, when a new day woke him at home, or when the night brought him to the town. Only the first comes after an `area-leaving` |
| `granted` | `grant()` paid out a reward |
| `gathered` | A gathering spot was picked (same step as its `interact` and its `dropped`) |
| `dropped` | Something taken from the world was spilled as pieces at a spot, with the item and the whole count (a monster's drop, a felled tree's wood, a gathering spot's or a harvested crop's item) |
| `drop-landed` | A piece touched the ground; `bounce` counts its touches from 1 |
| `drop-pulled` | A settled piece near the mage started to fly to him |
| `drop-collected` | A piece reached the mage and went into the bag, with its item and count (its `granted` comes in the same step) |
| `plot-made`, `plot-watered`, `plot-fed` | An earth spell made a tile into a garden plot; a water spell watered one; an earth spell on a watered crop grew it a day there and then, with the crop and its growth |
| `sown`, `harvested` | A seed went into an empty plot; a ripe crop was picked, with the item and count (its `dropped` comes in the same step) |
| `plot-refused` | Nothing happened in the garden, with why: an empty plot and no seeds (`seeds`), a crop not watered today (`dry`), a watered crop not ripe yet (`growing`), or an earth spell with the garden already full (`full`) |
| `rock-chipped`, `rock-broken` | An earth spell chipped a rock in the mine and it still stands, with the chips so far and how many it takes; a rock broke, with the item and count it gave (its `dropped` comes in the same step) and `hole`, whether one of the floor's hidden holes was under it. Both carry `pause`, the steps of hit pause it started (0 when the mage did not chip it) |
| `floor-entered`, `floor-cleared` | The mage came onto a fresh floor of the mine, with its number, whether it is the deepest yet (`reached`), whether it is a new lift stop (`lift`) and how he came (`by`: the mouth, the lift or a hole); every monster on the floor is beaten, with where the far hole opened |
| `echo-struck`, `echo-answered` | A spell of the mage's landed on one of the last mage's old ones without being the same, with the spell he cast; the same spell undid it, or mended it (`seal`) |
| `town-level` | The growing town reached a level, with which |
| `boulder-cracked`, `boulder-broken` | An earth spell cracked the boulder at the smithy and it still stands, with the hits so far and how many it takes; it broke ([Learning to cast](lessons.md)) |
| `target-down`, `target-up`, `target-shaken` | One of Old Fen's targets went down, with the shape it is for and `back`, whether it will spring up again; one sprang up; one was hit in the wrong shape and only shook |
| `stones-came`, `site-opened` | A load of stone was set down on the square; stones were laid for a building of the growing town, with whose it is |
| `course-raised`, `building-raised` | An earth spell raised a course of its walls; the wind set its roof, and it is finished |
| `travellers-came`, `newcomer-settled` | The two travellers are on the square; one of them started to build |
| `patch-cleared` | A wild patch of the tower's hill was cleared, with where its things stood and how many patches are left |
| `building-woke`, `bathed` | A finished building's magic woke for the day, with the element that did it; the mage bathed in the hot pool |
| `tree-cut`, `tree-felled` | A wind spell bit into a forest tree and it is still standing, with the cuts so far and how many it takes; a tree came down, with the item and count it gave (its `dropped` comes in the same step; the pieces pop out when the crown lands). Both carry `away`, the side it leans and falls to (1 east, -1 west, away from whoever cut it), and `pause`, the steps of hit pause it started (0 when the mage did not cut it) |
| `day-ended`, `day-started` | The mage went to bed or passed out, or a defense night was over, and the next morning began (both in the same step, in that order) |
| `bought`, `sold` | One item changed hands at the store, with the gold it cost or paid |
| `repaired` | A tower repair was paid for (the `granted` that follows carries its unlock) |
| `brew-started`, `brew-ready`, `brew-collected` | The bench took the ingredients; the game minute the brew is ready was reached (once); the mage took the potion |
| `upgrade-ordered`, `upgrade-built` | A tower upgrade was ordered at the smith's book and paid for, with the gold; it was built, on the first step of a later day (see [Tower upgrades](tower-upgrades.md)) |
| `use-start`, `use-cancelled`, `item-used` | The mage began to eat or drink; a dodge broke it off and the item was kept; he finished and the item is gone (its effects land the same step) |
| `mana-restored` | An effect gave an actor mana |
| `quick-set` | An item was put in a quick slot |
| `act-refused` | Something a menu, a quick slot or the floating spell asked for was turned down, with why: `far`, `closed`, `gold`, `items`, `locked`, `done`, `brewing`, `not-ready`, `full`, `busy`, `spot` (a defense or a piece of furniture cannot stand there), `way` (a piece of furniture there would shut the mage off from the door, the bed or the bench) or `unknown` |
| `furniture-lifted`, `furniture-turned`, `furniture-moved`, `furniture-returned`, `furniture-tidied` | The floating spell (see [Moving the furniture](furniture.md)): a piece of the tower room's furniture rose into the air, with its prop id; the piece in the air turned, with its new facing; a piece was set down at a new spot, with its prop id, spot and facing; the piece in the air went back where it stood, with its prop id; every piece was put back where the room first has it |
| `defenses-unlocked` | Day 3 began (or a later day, for a World that skipped it): defenses can be made and placed |
| `defense-made`, `defense-placed`, `defense-lifted` | A defense was made from its materials and is in the pack; one was set down from the pack; one was taken back, with whether it went back in the pack |
| `held`, `bar-set`, `no-staff` | A hotbar slot was taken in hand; an item was put in a hotbar slot or taken off the bar; a rune was pressed with something other than the staff in hand |
| `defense-fired`, `defense-spent` | A trap burst or a ward pulsed, with the firings it has left; its last one was used and it is gone |
| `actor-slowed` | An effect with `slow` reached a monster |
| `night-omen` | A defense day shows a sign of its night, once each: `morning` as the day begins, `scout` the first time the mage is in the town before 6 PM, `dusk` once the bell has rung and he is in town. It carries the day and which night it is, from 1 |
| `rested` | The mage lay down at the bed on a defense day and got up at 6 PM, with the minute he lay down |
| `bell-rang`, `villager-sheltered` | 6 PM on a defense day; a villager went into the inn |
| `night-started`, `wave-started`, `monster-arrived`, `monster-fled` | Dusk on a defense day; a wave's first group is due; one of its monsters walked in at a gate (or, with the gate `called`, a boss called it up beside itself); a monster left alive when the night was won ran off |
| `boss-arrived`, `boss-fell` | The raid's boss walked in at a gate, with its health (it also reports `monster-arrived`); it was beaten, with the day |
| `barrier-raised`, `barrier-broken` | A barrier dome came up (at dusk, or when placed mid-fight); monsters broke one down |
| `wall-banked` | An Earth wall's pillar raised on ground the beach's tide reaches set as a sandbank (see [The tide](tide.md)) |
| `land-lit`, `land-doused`, `land-bloomed`, `land-dug`, `land-filled`, `land-flowed` | The living ground, each at the middle of a cell: tall grass caught fire, a fire was put out, flowers came up on watered ash, a ditch was dug, filled in, or took its first water. `quiet` marks what follows by itself and makes no sound of its own (see [The living ground](land.md)) |
| `glass-charged`, `glass-emptied` | A spell left its elements in the stormglass (`with`), with the sky it made before (`was`) and makes now (`sky`); earth emptied it (see [The weather](weather.md)) |
| `bolt-marked`, `bolt-struck` | Lightning will land here in `steps` steps; it landed, on `hit` of the mage and the monsters |
| `moat-made`, `moat-dried` | An earth spell churned a frost ward's ground into a mud moat (`longer` when it was mud already); the mud dried |
| `night-ended` | The night was decided: `won` or `lost`, with the monsters beaten, the inn's health, the reward, the gold lost and the villagers hurt and killed. `day-ended` follows four seconds later with the reason `defended` or `overrun` |
