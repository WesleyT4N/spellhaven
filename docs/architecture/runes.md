# Runes and the grimoire

`src/game/runes.ts`. The mage builds a spell by pressing runes. Decided: there are four runes (fire, water, earth, wind), a spell holds up to two (`MAX_RUNES`), and the order they are pressed in does not matter. How many it holds now is `runeSlots(world)`: one (`START_SLOTS`) until the mage has learned the skill Twin runes, in the middle of the game, then two (see Slots below). The runes pressed so far are the combination, `world.spells.combo`, kept in the order pressed, and a shape key pressed with them is `world.spells.shape` (none: the combination's own shape). Cast looks the two up with `spellPressed(world)`, which is `spellFor` (see [the spell grammar](spells.md)), and that sorts the runes first.

```mermaid
flowchart TD
  skey["shape key (Intent.shape)"] --> sknown{"shape learned?"}
  sknown -- no --> srefused["shape-refused"]
  sknown -- yes --> sfresh["set the shape (shape-pressed);<br/>the runes stay, cast already or not"]
  key["rune key (Intent.rune)"] --> known{"rune unlocked?"}
  known -- no --> locked["rune-locked"]
  known -- yes --> full{"combination fills his rune slots,<br/>or already cast?"}
  full -- yes --> fresh["start a new combination"] --> add
  full -- no --> add["add the rune (rune-pressed)"]
  cast["cast pressed (stepMage calls beginCast)"] --> any{"any runes?"}
  any -- no --> f0["spell-fizzled: empty<br/>costs nothing"]
  any -- yes --> row{"spellFor(combo, shape)<br/>finds a row?"}
  row -- no --> f1["spell-fizzled: unknown<br/>lose FIZZLE_MANA, runes cleared"]
  row -- yes --> shp{"its shape learned?"}
  shp -- no --> f3["spell-fizzled: shape<br/>costs nothing"]
  shp -- yes --> mana{"enough mana?"}
  mana -- no --> f2["spell-fizzled: mana<br/>costs nothing, runes kept"]
  mana -- yes --> go["spend the mana, mark the combination cast,<br/>the cast begins (cast-start)"]
  go --> off["the spell goes off (stepSpells)"]
  off --> first{"first time?"}
  first -- yes --> disc["noteCast: into world.spells.known,<br/>spell-discovered, grant XP"]
  disc --> xp["readRunes, next step:<br/>XP reached a rune's unlockXp? grant its flag, rune-unlocked"]
```

- **Shapes.** `intent.shape` (7, 8, 9 and 0 on the keyboard: Bolt, Spray, Ring and Wall) sets the shape the next cast goes in and reports `shape-pressed`; it can come before the runes or after them, and a second shape key changes it. Like a rune it needs the staff in hand. It never drops the runes (Wes, 2026-12-22): after a cast it reshapes the ones still loaded, so cast sends the same runes again in the new shape, and pressed with cast in the same step (a flick of the touch cast button) it does so at once. If a rune is pressed instead, the new spell starts in that shape (`world.spells.reshaped`). A combination that already fills his rune slots keeps its shape when the next rune starts it over. A shape he has not learned is refused (`shape-refused`) and changes nothing. With no shape pressed, a combination casts in its named spell's own shape, so the old way of casting works as it did.
- **Learning shapes.** Decided (Wes, 2026-12-18, the spell crafting design): the shapes he knows are `world.spells.shapes`. `newGame` starts it at `START_SHAPES` (Bolt and Spray, in `data/spells.ts`); a plain `newWorld` knows all four. `shapeKnown` reads it and `learnShape` adds one and reports `shape-learned` with where it came from. A combination whose own spell is in a shape he has not learned (Steam, Heal, Mist and Sandstorm are rings) fizzles with the reason `shape` and costs nothing; in a learned shape it casts. Old Fen teaches Ring: the first talk once he has `RING_LESSON_HEARTS` (2) hearts, one more than his target practice gives, guided story or not, is his `story.ringLesson` pages instead of his own line (`storyTalk` in `story.ts`). The forest's rune stone teaches Wall (`lessons.ts`): it stands in the west glade grown over with brambles (prop stage 0, `rune-stone-overgrown.png`); any fire effect that lands on it burns them off for good (stage 1, `rune-stone.png`, `brambles-burned`), and then interact on it (the touch button says Read) teaches Wall. The hearts and the stone's place are placeholders.
- **Clearing.** `intent.clear` (H, or the touch screen's cross) drops the runes and the shape pressed so far and reports `combo-cleared`. It costs nothing, touches nothing else, and does nothing with nothing pressed.
- **Repeating.** The combination stays loaded after a cast, so pressing cast again repeats the spell. The next rune press starts a new combination, in its own shape unless one was pressed since the cast, as does a press on one that already fills his rune slots (with one slot, every press starts over).
- **Fizzles.** Decided: a failed spell wastes a small bit of mana. A combination with no row in the spell table costs `FIZZLE_MANA` and clears the runes. Decided: the same rune twice casts an empowered version of that rune's spell, so today every combination has a row and this fizzle cannot happen in play; it is kept for combinations that mean nothing later (`tests/runes.ts` takes a row out to check it). Pressing cast with no runes, or with too little mana, costs nothing.
- **Mana.** A spell's mana is spent as its cast starts: its row's `mana`, less what the Thrift skill takes off (`manaCost` in `skills.ts`; the HUD and the grimoire show the same cost), or nothing for the fifth spell of each five with Free magic (`nextFree`). It comes back by itself, a point every half second while he is not casting (see [Actors and the mage](mage.md)), and food and potions restore it faster ([the store, the alchemy bench and eating](store.md)).
- **The grimoire.** `world.spells.known` lists the spells the mage has cast, in the order he found them, built spells (`steam:bolt`) as well as named ones. The first cast of a spell reports `spell-discovered` and pays XP through `grant()`: `DISCOVERY_XP` (3) for runes he has not combined before, and `SHAPE_XP` (1) for the same runes in another shape. There are 14 combinations and four shapes, so trying everything is worth something but does not fill the skill tree.
- **Hints.** Decided: the player experiments freely, and villagers and requests sometimes hint at a combination. `giveHint(world, events, spellId)` is what they call: it puts the spell in `world.spells.hinted` and reports `spell-hinted`, and the grimoire shows that spell's hint line, the script's `spell.<id>.hint`, until he casts it. Nothing calls it yet but the dev script.
- **Slots.** Decided: a new game starts with all four runes and one rune slot, so only the four plain spells (one rune each) can be cast. The second slot is a later skill, Twin runes, at the foot of the tree's Magic branch (`TWIN_RUNES`, see [Levels and the skill tree](skills.md)): `runeSlots` reads the most slots a learned skill gives (`skillSlots`), and from then on two runes combine. So nothing asked of him before then may need a two-rune spell: whatever a healing spell does, a healing potion does too. Learning it puts "Your staff holds two runes now." on screen. A plain `newWorld` has no story, so it starts with Twin runes, free; `beginStory` (and so `newGame`) takes every skill away. The XP for a discovery is a placeholder: the four plain spells pay 12, which is level 2.
- **Unlocks.** A rune row may name an `unlock` flag, and is locked until `world.progress.unlocks` holds it. A row with an `unlockXp` is unlocked by `readRunes` when the XP total reaches it, whatever earned the XP. No row has either today; they are kept for runes discovered later.
