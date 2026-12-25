# Sound

The rules never play a sound. `src/scenes/sound.ts` decides what should be heard and `src/engine/audio.ts` plays it. The play scene owns one `SoundDirector` and tells it what happened each step.

```mermaid
flowchart LR
  ev["A step's events"] --> pick["soundsForEvents<br/>each sound at most once a step"]
  world["The World, read only"] --> feet["footstepAt, footstepSound<br/>by the ground underfoot"]
  world --> amb["ambientSounds<br/>crabs, the cauldron, the sea"]
  talk["The talk box,<br/>letters as they appear"] --> babble["Babbler, babbleAt<br/>the speaker's voice"]
  babble -- "playSound(path, rate)" --> audio
  world --> music["musicFor<br/>area, then hour"]
  world --> amb["ambienceFor<br/>area, tall grass burning near"]
  ui["Menu input"] --> menu["inMenu, menuOpened"]
  pick --> dir["SoundDirector"]
  feet --> dir
  amb -- "on a live step only" --> dir
  music --> dir
  amb --> dir
  menu --> dir
  tables["assets/audio/sounds.json, music.json, ambience.json, voices.json<br/>file, volume, rate, loop points"] --> dir
  dir -- "playSound(path), playMusic(path), playAmbience(path), setMusicDuck" --> audio["engine/audio.ts"]
  files["assets/audio/sfx, music, ambience<br/>MP3, through the registry"] --> audio
  audio --> buses["sounds bus (with the ambience) and music bus,<br/>master (mute), output"]
```

| Heard | When |
| --- | --- |
| `cast-charge` | `cast-start` |
| `spell-fire`, `spell-water`, `spell-earth`, `spell-wind`, `spell-heal`, then `shape-bolt`, `shape-spray` or `shape-ring` | `spell-cast`: a spell is heard as its parts (`spellSounds`): one sound for each element tag among its effects (two fire runes are one fire sound), then its shape's. A Wall has no shape sound here: it is heard as it rises (`wall-raised`). `shape-spray` is built by `scripts/whoosh.py`; `shape-bolt` is a generated take run through `FILTERS` in `scripts/audio.py` |
| `impact-fire`, or `hit` for any other spell | `shot-burst` |
| `hit`, or `mage-hurt` when it is the mage; `hit-weak` or `hit-resist` | `actor-hurt`; a hit marked `weak` plays a bright crack (`hit-weak`), one marked `resisted` a dull thunk (`hit-resist`). Burning's ticks play `burn-tick` |
| `wall-bank` | `wall-banked`: an Earth wall sets as a sandbank against the tide |
| `grass-catch`, `grass-douse`, `ash-bloom`, `earth-dig`, `earth-fill`, `water-run` | `land-lit`, `land-doused`, `land-bloomed`, `land-dug`, `land-filled` and `land-flowed`, unless the event is `quiet`. Built by `scripts/landsfx.py` |
| `bolt-gather`, `bolt-strike`; `glass-charge`, with `glass-turn` when the coming sky changes; `glass-empty` | `bolt-marked`, `bolt-struck`; `glass-charged`; `glass-emptied`. Built by `scripts/weathersfx.py` |
| `echo-struck`, `echo-free`, `seal-mend` | `echo-struck`: the wrong spell at one of the last mage's old ones; `echo-answered`: a lesson undone, or her seal mended. From the trail's own `look/look.ts`, built by `scripts/trailsfx.py` |
| `stone-rise`, `roof-lift`, `roof-land`, `weeds-go`, `spring-wake`, `building-wake`, `way-open`, `bath` | The growing town's `stones-came` and `course-raised`, `building-raised`, the roof landing (from `GrowingView.takeThud`), `patch-cleared` by wind and by water (fire plays `brambles-burn`, earth `rock-break`), `building-woke` (the gate has its own) and `bathed`. From `features/growing/look/look.ts`; existing files at other speeds, stand-ins |
| `shell-block` | `hit-blocked`: a hit bounced off the Shell Crab's shell. A stand-in, built by `scripts/clink.py` |
| `imp-lunge`, `capling-spit`, `shade-slam`, `crab-snap`, `mite-lunge`, `slime-spit`, `moth-dive`, `ram-charge`, `toad-croak` | `monster-strike`: each monster's attack has a sound of its own, picked by its row through `STRIKE_SOUND` in `sound.ts` (a swish, a wet pop, a low slam, pincers snapping shut, the moth's swoop, the ram's charge, the toad's mending croak). The first four are stand-ins, built by `scripts/attacksfx.py` and `scripts/clink.py` |
| `briar-slam`, `briar-call`, `golem-stomp`, `golem-hurl` | `monster-strike` of a boss: each of its moves has its own, picked by the strike's `move` through `MOVE_SOUND` before `STRIKE_SOUND`. `monster-mended` and `monster-called` are silent, heard as their strike |
| `hall-shut`; `queen-warn-fire`, `-water`, `-earth`, `-wind`; `queen-fire`, `queen-wave`, `queen-quake`, `queen-winds`; `queen-broken`; `queen-sink`, `queen-rise`; `queen-glide`; `queen-stage`; `queen-ball`, `queen-spikes`, `queen-whirl-gone`; `queen-falls`, `queen-crack`, `queen-dust` | The mage queen's duel, from `features/queen/look/look.ts`: the door shutting as she asks; each stone lighting, with a note of its own; each spell leaving her; one broken; going down and standing up; gliding; a new stage; a fireball, the spikes and a whirlwind ending; her health running out, a stone cracking, and her going |
| `way-call`; `stair-open` | The way down to the mage queen, from `features/descent/look/look.ts`: the light reaching the seal; the old stair opening |
| `siege-gathers`; `siege-thud`; `siege-goes`; `siege-ends`; `inn-opens` | The night the queen attacks: her monsters at the gates, in the look in on the town and as he goes down again; a blow on the shield, heard under the mountain (`SiegeView.takeThud`); the monsters leaving; the shield going down; each villager coming out of the inn. From `features/siege/look/`. The blows on the shield in the looks in are the defense night's `shield-hit` |
| `supper-set`; `supper-toast` | [Supper in the square](the-supper.md): each piece of the table set down in front of him, and mugs together as he sits down with them. The bell is the inn's `bell`, and a lantern that catches rings the tower stones' chimes. From `features/supper/look/look.ts` |
| `target-break`, `dummy-knock`; `dummy-up`; `target-thud` | Old Fen's targets, from `features/primer/look/look.ts`: the straw one bursting and a dummy flopping over (`target-down`), a dummy springing up, and one that only shook. The boulder at the smithy is heard as the mine's rocks are, `rock-chip` and `rock-break` |
| `monster-notice`, or `crab-tuck` for a monster with a shell | `monster-noticed`: a monster turns to look, or a Shell Crab shuts itself in as it notices |
| `monster-windup` | `monster-windup` |
| `spit-splat`, or `boulder-land` | `spit-landed`: a glob comes down; one wider than 22 pixels is a boss's boulder and smashes |
| `gate-puff`, or `call-rise` | `monster-arrived` and `monster-fled`: a monster comes in at a gate or runs off; one a boss called (the gate `called`) bursts out of the ground |
| `boss-arrive`, `boss-fall` | `boss-arrived` (a low war horn note) and `boss-fell` |
| `monster-die` | `actor-died` for a monster |
| `mage-down`, `mage-woke` | The events of the same name; `mage-down` also for `day-ended` when he passed out |
| `lock-on`, `lock-off` | The events of the same name. `lock-off` is the same file as `lock-on`, played lower |
| `interact` | The event of the same name |
| `iris-close` | `area-leaving`: the circle closes on the mage as he steps onto an exit. A stand-in, built by `scripts/irissfx.py` |
| `area-change` | `area-changed`, as he arrives in the other area |
| `gather` | `gathered` and `harvested` |
| `sow` | `sown` |
| `furniture-lift` | `furniture-lifted` |
| `furniture-set` | `furniture-moved`, `furniture-returned` and `furniture-tidied` |
| `refuse` | `plot-refused`, `act-refused`, `no-staff` and `rune-locked`: one soft knock for anything asked for that cannot be done |
| `discover` | `spell-discovered`, `rune-unlocked`, `defenses-unlocked` and `town-named` |
| `level-up`, `skill-learn` | `level-up`; `skill-learned` |
| `second-breath` | `second-breath`: the Second breath skill gets the mage up from a knockout |
| `page-turn` | `spell-hinted` and `story-card` |
| `heart` | `friendship` when points were gained |
| `equip` | `held`: something taken in hand. Setting a hotbar slot (`bar-set`) plays `ui-select` |
| `coin`, `pickup` | `granted` with gold (a sale pays through `grant`), with items; `coin` also for `bought` and `sold`, `pickup` also for `brew-collected`. A step that catches a drop plays `drop-collect` instead of `pickup` |
| `drop-land`, `drop-collect` | `drop-landed` on a piece's first bounce (later bounces are silent); `drop-collected`, a little higher for each catch within `CATCH_RUN` steps of the last (`catchRate`). `dropped` and `drop-pulled` are silent |
| `repair`, `brew-start`, `brew-ready` | `repaired`, `brew-started`, `brew-ready` |
| `eat`, `drink` | `item-used`, by whether the item is eaten or drunk |
| `note-pin`, `progress` | `request-opened` from the board; `request-progress` |
| `request-new`, `request-done`, `request-spoiled` | `request-taken`, `request-done`; `request-failed` for any reason but `closed` |
| `footstep`, `footstep-dirt`, `footstep-cobble`, `footstep-planks`, `footstep-forest`, `footstep-sand` | Every 18 steps while the mage walks, at four slightly different pitches in turn. `footstepSound` picks which by the terrain under his feet (`terrainAtPx`, the same corner grid the ground is drawn from): grass, dirt, cobbles, planks, forest floor or sand |
| `rune-select` | `rune-pressed` |
| `fizzle` | `spell-fizzled` |
| `ui-open`, `ui-move`, `ui-select`, `ui-confirm`, `ui-close` | A menu opened (over the game or over another menu), the cursor moved, something was chosen in a menu that stays open (confirm or a tap: a buy, a volume, a key to change), a menu closed by confirm or by cancel. `menuSound` picks which, and the title screen's menu uses it too |
| `ward-set`, `ward-pulse`, `barrier-rise`, `barrier-break` | `defense-placed`, a ward's `defense-fired` (a trap's plays `impact-fire`), `barrier-raised`, `barrier-broken`. Taking a defense back plays `pickup` |
| `shield-rise`, `shield-hit`, `shield-break` | `shield-raised`, a blow on the shield over the inn (`actor-hurt` on it), `shield-broken` |
| `moat-churn`, `moat-dry` | `moat-made`, `moat-dried` (a frost ward's mud moat) |
| `craft`, `ward-spent`, `frost-slow` | `defense-made`, `defense-spent`, `actor-slowed` |
| `door-shut` | `villager-sheltered`: a villager goes indoors for the night |
| `omen` | `night-omen` with the scout (the morning page has the card's sound and dusk the bell). `rested` plays `sleep` |
| `bell`, `wave-horn` | `bell-rang` and `night-started`; `wave-started` |
| `night-won`, `night-lost` | `night-ended`, by its result |
| `day-start`, `sleep` | `day-started`; `day-ended` when he went to bed. A defense night's `day-ended` plays nothing, as the night's own fanfare has played |
| `crab-scuttle` | From the World (`ambientSounds`): every 14 steps of a Shell Crab's own clock while it moves shut (approaching, or walking back home) within 320 pixels of the mage |
| `dazed` | From the World: 12 steps into a shelled monster's `recover` state, as it slumps after its pinch, within 320 pixels |
| `bubble` | From the World: every 96 steps while a brew is on and the mage is in the area with the bench |
| `wave-wash` | From the World: every 288 steps on the beach (`AREA_SOUND`) |

While a defense night is on, `musicFor` plays the `defense-night` track whatever the hour.
| `tree-chop`, `tree-crack` | `tree-cut` plays the chop; `tree-felled` plays the chop and the crack of the trunk giving way |
| `tree-crash` | A felled tree's crown hits the ground, a moment after `tree-felled`. `WorldLooks` has it played when `TimberView` reports the fall's crash frame, not from an event |

`ambientSounds(world)` is for things that move with no event of their own. Like the footsteps it reads the World each step and gives each sound at most once. The director plays what it gives only on a live step (`liveSteps` changed, see [The World and the step](world.md)), so a hit pause, which holds every actor's clock still, does not repeat one.

Talk is babbled. The talk box types a line out at 45 letters a second and owns a `Babbler`, which it tells each step which letters have just appeared. The babbler says at most one syllable per `every` steps of its voice: `babbleAt` turns the newest letter into one of the voice's five syllable files (a vowel is its own syllable, any other letter falls on one by its code) at a pitch that strays from the voice's own by up to `spread`, worked out from the letter and its place, so a line always sounds the same. A space or punctuation says nothing, a line ending in a question mark lifts at its end, and skipping to the end of a line is silent. The voices are rows of `assets/audio/voices.json`, keyed by villager id (`voiceFor`), with `default` for a speaker who has no row; the talk box only needs the speaker's id and the line, whatever the line came from. To give a new speaker a voice, add a row: pick one of the six syllable sets and set `rate` (pitch), `spread`, `volume` and `every` (pace).

Music: `musicFor` asks the features first (`track`: the mage queen's hall is quiet but for the duel's own `duel`, and the town plays `home` while they are at supper and `title` under the last scene), then picks the area's own track if `AREA_MUSIC` lists one (the forest has `forest`, the mine `mine`, from its own `look.ts`, a gentle, curious piece of kalimba and marimba over a low string drone, both floors of the tower the calm `home` theme), otherwise the town's day track (so the beach plays the town's music: it has no track of its own, only the `wave-wash` above), or its night track from 8 PM to 6 AM (placeholder hours, read from the clock in `world.time`). Asking for the track that is already playing does nothing, so the director asks every step. A change of track fades over about a second. While a menu is open the music drops to 45%. The title screen is not in play and has no World to ask, so `TitleScene` calls `titleSounds` each step instead: it asks for the `title` track (a calm night piece) at full level, and plays the menu's move and confirm sounds. Starting or continuing a game hands the music back to the director, which fades to the town's track.

Ambience: some places have a steady noise of their own that loops under the music. `ambienceFor` gives it from `AREA_AMBIENCE` or a feature's own (`ambience`): the tower's room and the mage queen's hall have `hearth`, the fire crackling, and everywhere else has none, except that tall grass burning within `HEAR` of the mage is heard as `grass-fire`, as loud as `grassFire` says (more of it and nearer is louder), and that the weather has a noise of its own outside (`SKY_AMBIENCE`: `rain`, `storm`, `fog`). Falling rain drowns out a grass fire, and on a wet day the tower's room has `hearth-rain`. The tower's top floor hears the weather as it is outside, past its windows. Its rows are in `assets/audio/ambience.json` (a file and a volume; the whole file loops). The director asks for it every step with `playAmbience`, like the music, and the title screen asks for none, so leaving a game for the title stops it.

`engine/audio.ts`:

- Most browsers will not let a page make sound before the player presses a key or touches the screen. `initAudio()` (called at boot) creates the `AudioContext` straight away, decodes every file under `audio/sfx/` once the pictures are in (`initAudio(ready)`: the first screen has the network to itself), queues the music that was asked for and asks the browser to run it: where the browser allows sound at once the title's music plays as the page opens, and elsewhere it plays from the first key press or touch with nothing left to decode. Short sounds asked for while the context is not running are dropped. `playSound` also starts nothing while sound is muted or the master or sounds volume is at 0; the request is logged as not heard. A track is decoded the first time it plays.
- `playAmbience(path, volume)` is a second looping channel beside the music, for the ambience. It plays the whole file round and round on the sounds bus, so the sounds volume sets how loud it is, fades in over about half a second, fades out when another is asked for or `null`, and asking again for the one playing only changes its volume. It is decoded the first time it plays, and one asked for before the first key press or touch starts then. `scripts/audio.py` builds such a file so that its end runs into its start.
- Every build but the one-file one keeps each music track and ambience as a file beside the page, so it is downloaded only when it first plays, and the short sounds as one file (`scripts/assetPacks.ts`), fetched once. The asset lab plays any of them by itself with `audition`. The one-file build holds them as data URLs, which `assetBytes` (in `engine/assets.ts`) decodes without a fetch, since a claude.ai page may not fetch a data URL.
- Once a music track or an ambience has faded out, its decoded sound is let go (`release`): a minute of music is about 20 MB once decoded, so only what is playing stays in memory. Asked for again, it is fetched (from the browser's cache) and decoded anew. The short sounds stay decoded.
- A track loops between the `loopStart` and `loopEnd` seconds in `music.json`. `scripts/audio.py` writes those and builds the file so that what follows the loop's end is what follows its start.
- Audio rests while the tab is hidden. M mutes everything; the choice is not saved yet.
- The player's three volumes (everything, music, sounds) come from the options menu. `setVolumes()` sets them on the master, music and sounds buses, under the mute and the menu duck, and `applyVolumes()` in `scenes/sound.ts` hands the stored ones over at boot.
- Every request is logged with whether it could be heard, and `audioState()` reports the log, the music, the ambience and the output level. The dev hook, `npm run drive` and the tests read that. In Node there is no `AudioContext`, so requests are logged and nothing plays.

Sound is not part of the World and nothing about it is saved. The director only reads the World; `tests/sound.ts` checks that a game with sound and one without stay identical.
