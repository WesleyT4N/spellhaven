# Villagers and talk

`src/game/villagers.ts`, `src/game/talk.ts` for what they say, and the table `src/game/data/villagers.ts`. A villager is an ordinary actor in its area's list, so spells, collision and drawing need nothing special, plus a record in `world.villagers.byId` for what only villagers have: friendship points, what they have said, where they are on their route, and whether they have died.

Each villager has a route: a list of points from where they stand by day to where they stand in the evening. They walk it in straight legs and walk back the same way, so there is no pathfinding; `tests/villagers.ts` checks that every leg is clear. The clock in `world.time` decides which end they want: home from 6 PM until 6 AM, at work otherwise. The day loop runs that clock, and a hit pause holds it along with everything else.

```mermaid
flowchart TD
  s["stepVillagers, for each villager"] --> d{"actor gone<br/>or at zero HP?"}
  d -- yes --> dead["mark the record dead,<br/>for good"]
  d -- no --> m{"a new day since<br/>the last step?"}
  m -- "yes, and hurt" --> rest["get REST_HP back<br/>(actor-healed, source rest)"]
  m --> g
  rest --> g["goal: home if hurt or it is evening,<br/>else work"]
  g --> seen{"new day, or the mage<br/>is in another area?"}
  seen -- yes --> settle["settle: put them on the goal,<br/>or the nearest route point the mage is not on"]
  seen -- no --> walk["walk: one step along the current leg.<br/>Wait if the mage or a monster is in the way.<br/>Turn round on the leg if the goal changed"]
```

- A villager a feature has taken over for now is passed over (`takenUp`): at [supper in the square](the-supper.md) that feature walks them.
- Villagers walk at half the mage's speed and wait for the mage and for monsters, but pass through each other, so two can never jam a lane.
- A villager who has lost HP is injured: they go home and stay there until they are whole. Each new morning gives back `REST_HP`, and a heal from the mage works at once.
- A villager at zero HP is removed with every other dead actor, and their record is marked dead on the same or the next step. `villagerAlive(world, id)` is what requests should ask.
- Friendship is points, shown as hearts: 100 points a heart, five hearts. `addFriendship` is the only way it changes, and requests should pay through it. Hearts give nothing yet (decided for the MVP).

![Maren in the talk box, with her portrait, what she does and her five hearts, all still empty](../media/talk.png)

What the interact key reaches is worked out by `reachOf` (`reach.ts`; `reachTarget` gives the same without where the thing is): the nearest actor, usable prop or garden plot to a point `REACH` (16) pixels in front of the mage, within `REACH_RADIUS` (26) of it, measured to an actor's feet, a prop's blocked ground (or its base point if it blocks none) and a plot's middle. When nothing is in that circle, the nearest such thing within `REACH_AROUND` (30, about a tile) of the mage himself is reached instead, whichever way he faces, so a herb beside or behind him is picked without turning to it first. Anything in front always wins over anything only around him. When the key reaches something that way, `stepInteract` turns him to face it (`dirToward`) before reporting the `interact` event, so he is seen picking it; locked onto a foe, he uses it without turning. The numbers are placeholders.

```mermaid
flowchart LR
  press["Interact pressed"] --> front{"Anything within REACH_RADIUS<br/>of the point REACH ahead?"}
  front -- yes --> near["The nearest one to that point"]
  front -- no --> around{"Anything within REACH_AROUND<br/>of the mage himself?"}
  around -- yes --> turn["The nearest one to him;<br/>he turns to face it"]
  around -- no --> none["Nothing reached"]
  near --> ev["interact event"]
  turn --> ev
```

Talking is a rule, not just a menu. `stepTalk` (`talk.ts`) runs right after `stepInteract`: if the interact key reached a living villager, they turn to face the mage and a `talk` event carries the line. The story comes first: `storyTalk` (`story.ts`) may hand back pages for them to say, and saying them moves the story on. Otherwise the line is their hurt line if injured, a hello the first time, their evening line at home, and otherwise the next of their daytime lines in turn (their `peace` lines once no monster comes to the town any more). The lines come from the script (`villager.<id>.hello`, `.day`, `.peace`, `.evening` and `.hurt`, see [The script](script.md)), and whatever line is said, `stepTalk` puts the town's name in place of `{town}` and the mage's in place of `{name}` (`told`). The first talk with each villager each day adds `CHAT_POINTS` of friendship. The play scene answers the `talk` event by opening the talk box (see [Scenes, overlays and HUD](scenes.md)). Once the villager has been met and is not hurt, `stepTalk` first asks `requestTalk` whether they have something to say about a request of theirs, and that line is said in place of the daytime one. What they have seen the mage do, or been told he did, comes next (`newsTalk`, see [The town's memory and gossip](memory.md)): the newest thing they have not yet brought up, before a mere reminder of an open request.

**Soaked and muddied.** Villagers hold lasting states too, but only Wet and Muddy: no friendly fire, so fire leaves nothing on one and does not steam or bake what they hold (see [Lasting states and reactions](states.md)). The mage's water and earth reach them although they are on his side. A Muddy villager walks at half speed (`speedShare`). Right before `stepVillagers`, `stepRemarks` (`talk.ts`) reads the step's `state-changed` events: a villager just made Wet or Muddy says their line for it (`villager.<id>.wet`, `.muddy` in the script) as a `villager-remark`. Each row's `feels` says how they take each state: one they like adds `CHAT_POINTS` of friendship, once a day (`likedDay`); one they dislike only gets a grumble and costs nothing (decided by Wes, 2026-12-18). Who likes what is Claude's placeholder, from the design: Tobin likes a soaking, Wick likes mud, Maren dislikes getting wet. The play scene shows a remark over the villager's head (`remarks.ts`): dark letters on a box of the UI kit's paper with a thin outline and a tail (`bubble`, `bubble_tail`; Wes's pick), typing out two steps a letter in their babble voice (`Babbler`), which is heard only while the box is on the screen (`overHead`), following them as they walk, for three seconds or longer for a long line, then fading; a new one replaces the one they were saying. The box of one who stands near the side of the screen is moved in to stay whole.

Placeholders: the routes and both spots, 30 HP, the walking speed, the 6 PM and 6 AM hours, the heart sizes and the daily chat points, the morning rest amount, and every line of talk (drafts in the script, to be edited).

Every villager has a standing frame for each of the 8 facings and a walk clip in each, so they turn the way they walk, face the mage when spoken to, and face south once they reach their spot. Walking is their only animated action so far; standing is a still frame.
