// What every entry of the script is: where it belongs, who says it, when it shows and how much room it has.
// Worked out from the game's own tables, so a new villager, request, spell or story beat brings its entries with
// it. The tests check script/script.json against this list (tests/script.ts), scripts/scriptsync.ts sends it to
// the script editor page with the words, and checkScript() is what both use to say what is wrong with a script.
import { INTRO, DAYS, LINES, CARDS, NAME_MAX, NAME_MIN } from '../game/data/story';
import { ALL_REQUESTS, ASKED } from '../game/data/requests';
import { DEEDS, type DeedId } from '../game/data/deeds';
import { SPELLS } from '../game/data/spells';
import { VILLAGERS, villagerRow } from '../game/data/villagers';
import { HOMES, NEWCOMERS, WAYS } from '../game/data/growth';
import { keysOf } from '../guards';

export interface ScriptEntry {
  /** The entry's key in script/script.json. */
  id: string;
  /** Where the editor files it: a section (Story, Villagers ...) and a group inside it (a villager, a request). */
  section: string;
  group: string;
  /** What this entry is, in a few words. */
  label: string;
  /** Who says it, if somebody does. */
  who?: string;
  /** When the player reads it, and anything to know when writing it. */
  note: string;
  /** The most characters one line may have, so it fits where it is drawn. */
  max: number;
  /** The fewest and the most lines it may have: pages of a speech, or lines a villager goes round. */
  min: number; most: number;
  /** Words in braces or square brackets the game fills in, which this entry may use. */
  tokens: string[];
}

/** Which villager says each of the story's speeches, and when. */
const STORY: Record<keyof typeof LINES, { who: string; group: string; label: string; note: string }> = {
  welcome: { who: 'maren', group: 'The arrival', label: 'Maren meets the mage', note: 'On the south road, the first time the mage talks to her. The naming screen opens after the last page.' },
  named: { who: 'maren', group: 'The arrival', label: 'Maren hears the name', note: 'Right after the town is named. She then walks to the square.' },
  square: { who: 'maren', group: 'The arrival', label: 'Maren in the square', note: 'When she and the mage reach the square.' },
  wickLeads: { who: 'wick', group: 'The arrival', label: 'Wick offers to lead', note: 'Added after his thanks for the lantern. He then runs ahead up the lane.' },
  lane: { who: 'wick', group: 'The arrival', label: 'Wick at the end of the lane', note: 'Where he stops, by the sign for the tower.' },
  fenWarning: { who: 'fen', group: 'Later days', label: 'Fen warns of the first night', note: 'Day 3, the day before the first defense night, when the defenses unlock. A night comes every third day.' },
  ringLesson: { who: 'fen', group: 'Later days', label: 'Fen teaches the Ring shape', note: 'The first time the mage talks to Fen once they are friends (one heart). The mage learns the Ring shape as it opens: spells spread out all around him. Steam, Heal, Mist and Sandstorm are rings by nature and wait for it.' },
};
const SPEAKERS: Partial<Record<string, { who: string }>> = STORY;
/** The villager who says one of the story's speeches (a key of LINES), by id. */
export const storySpeaker = (key: string): string | undefined => SPEAKERS[key]?.who;
const CARD_NOTES: Record<string, { label: string; note: string }> = {
  opening: { label: 'Opening card', note: 'Shown over black as a new game starts, one line fading in after another.' },
  home: { label: 'First time in the tower', note: 'Shown over the tower room the first time the mage steps inside.' },
  'omen-first': { label: 'Morning of the first night', note: 'Day 4, as the mage wakes: the first sign that monsters come tonight.' },
  omen: { label: 'Morning of a later night', note: 'Day 7 and every third day after, as the mage wakes.' },
  'scout-first': { label: 'The scout at the east gate, first night', note: 'Day 4, the first time the mage walks into town: the view slides to the east gate, where one Bramble Imp is watching. These lines show under it, one at a time.' },
  'scout-deep': { label: 'Scouts at the east gate, the raid from the mine', note: 'The same look at the gate on the day of the raid the Slag Golem leads (day 7 first): Rubble Mites and a Shell Crab stand there.' },
  'scout-briar': { label: 'Scouts at the east gate, the forest raid', note: 'The same on the day of the raid the Briar Mother leads in full (day 10 first): Bramble Imps and Dusk Moths stand there.' },
  'scout-dusk': { label: 'Scouts at the east gate, the mixed raid', note: 'The same on the day of the raid that comes from every side (day 13 first): Dusk Moths and a Shell Crab stand there.' },
  'dusk-first': { label: 'Dusk at the east gate, first night', note: 'Day 4 as the inn bell rings at 6 PM: the view slides to the east gate, where the night\'s monsters wait with their boss, the Briar Mother, behind them. These lines show under it. They say what the boss is weak to (fire).' },
  'dusk-deep': { label: 'Dusk at the east gate, the raid from the mine', note: 'The same at 6 PM before the raid of mine and beach monsters. Its boss is the Slag Golem: fire and earth do half to it, water does double.' },
  'dusk-briar': { label: 'Dusk at the east gate, the forest raid', note: 'The same before the forest\'s raid. Its boss is the Briar Mother: water, wind and earth do half to her, fire does double.' },
  'dusk-dusk': { label: 'Dusk at the east gate, the mixed raid', note: 'The same before the raid that comes by all four gates with many Dusk Moths, which fly over walls until they are soaked. Its boss is a bigger Slag Golem.' },
};

/** The last mage's scenes (features/trail/), by old spell: what each is called, and what stands there. */
const MEMORY: Record<string, { label: string; note: string }> = {
  'old-fire': { label: 'The ball of fire by the tower', note: 'At the ball of fire hanging in front of the tower. The first most players find, so she says who she is here.' },
  'old-wind': { label: 'The wind by the pond', note: 'At the whirlwinds by the pond in the forest.' },
  'old-wall': { label: 'The wall on the beach', note: 'At the stone wall out on the beach\'s flats, which stands in the sea by evening.' },
  'old-seal': { label: 'The seal in the mine', note: 'At her fading seal over the crack on the mine\'s fifth floor. The last one: it says where the monsters come from.' },
};

/** What each thing villagers remember is called in the editor. */
const DEED_NAMES: Record<DeedId, string> = {
  'lit-lantern': 'The lantern lit', 'lantern-out': 'The lantern put out', 'hearth-out': 'The hearth put out', 'forge-out': 'The forge put out',
  'burnt-washing': 'The washing scorched', 'burnt-crop': 'The cabbages burnt', 'lit-hay': 'The hay set alight', 'watered-field': 'Tobin\'s field watered',
  soaked: 'A villager soaked', muddied: 'A villager covered in mud', healed: 'A villager healed', helped: 'A villager helped (a request done)',
  beat: 'Monsters beaten', felled: 'Trees felled', 'dug-deep': 'Deeper into the mine', fainted: 'The mage collapsed',
  'beat-boss': 'A raid\'s boss beaten', 'held-night': 'A defense night held', 'lost-night': 'A defense night lost', 'hurt-night': 'A villager hurt in the night',
  'raised-building': 'A building finished', 'newcomer-settled': 'A newcomer moved in',
};

const TALK = 150, SPEECH = 190, TOWN = '{town}';
/** A remark over a villager's head: short, so it fits on two lines there. */
const REMARK = 48;
const nameOf = (id: string): string => villagerRow(id)?.name ?? id;

/** Every entry the game reads, in the order the editor shows them. */
export function scriptCatalogue(): ScriptEntry[] {
  const out: ScriptEntry[] = [];
  const add = (e: Omit<ScriptEntry, 'min' | 'most' | 'tokens'> & Partial<Pick<ScriptEntry, 'min' | 'most' | 'tokens'>>): void => {
    out.push({ min: 1, most: 1, tokens: [], ...e });
  };

  // --- the story
  for (const id of Object.keys(CARDS)) add({ id: `card.${id}`, section: 'Story', group: 'Story cards', label: CARD_NOTES[id]?.label ?? id, note: CARD_NOTES[id]?.note ?? 'A page of lines over a dark screen.', max: 110, most: 4 });
  for (const key of keysOf(LINES)) {
    const s = STORY[key];
    add({ id: `story.${key}`, section: 'Story', group: s.group, label: s.label, who: nameOf(s.who), note: `${s.note} Each line is one page of the talk box.`, max: SPEECH, most: 4, tokens: [TOWN] });
  }
  for (const [id, m] of Object.entries(MEMORY)) {
    add({ id: `memory.${id}`, section: 'Story', group: 'The last mage\'s trail', label: m.label, who: 'The last mage', note: `${m.note} Once the mage casts the same spell back at it she stands there, pale and see-through, and says these one at a time. She died old and at peace; she is brilliant, impatient and never finishes things.`, max: 130, most: 5 });
  }
  const beats = [...INTRO.map(b => ({ b, group: 'Goals: the arrival' })), ...Object.entries(DAYS).flatMap(([day, rows]) => rows.map(b => ({ b, group: `Goals: day ${day}` })))];
  const seen = new Set<string>();
  for (const { b, group } of beats) {
    // a goal that comes round again (set a defense, the night itself) is one entry, filed under its first day
    if (seen.has(b.id)) continue;
    seen.add(b.id);
    const keys = ['[interact]', '[cast]', '[rune0]', '[rune1]', '[rune2]', '[rune3]', '[craft]', '[bag]', '[requests]', '[grimoire]', '[dodge]', '[lock]'];
    add({ id: `beat.${b.id}.goal`, section: 'Story', group, label: `Goal "${b.id}"`, note: 'The quest tracker\'s line (top right) and the quest log\'s while this is the thing to do.', max: 40, tokens: b.id === 'meet' ? ['{n}', '{of}'] : [] });
    add({ id: `beat.${b.id}.hint`, section: 'Story', group, label: `Goal "${b.id}": how`, note: 'How to do it, under the goal in the quest log. Leave it empty for none. A word in square brackets becomes the key for that action.', max: 44, min: 0, tokens: keys });
    add({ id: `beat.${b.id}.touch`, section: 'Story', group, label: `Goal "${b.id}": how, on a touch screen`, note: 'Shown instead of the line above on a phone or tablet, where there are buttons and no keys. Leave it empty to reuse the line above when it names no key.', max: 44, min: 0 });
  }
  const lantern = { section: 'Story', group: 'Goals: the arrival', max: 40 };
  add({ ...lantern, id: 'beat.lantern.ask', label: 'Goal "lantern", before Wick has asked', note: 'Stands in for the lantern goal until the mage has talked to Wick.' });
  add({ ...lantern, id: 'beat.lantern.told', label: 'Goal "lantern", once it is lit', note: 'Stands in for the lantern goal after the lantern is lit, until Wick has said thanks.' });
  add({ id: 'names.town', section: 'Story', group: 'Town names', label: 'Names the naming screen offers', note: `One name per line, ${NAME_MIN} to ${NAME_MAX} letters. The first is what the town is called if the player never names it.`, max: NAME_MAX, most: 10 });

  // --- villagers
  for (const v of VILLAGERS) {
    const base = { section: 'Villagers', group: v.name, who: v.name, max: TALK, tokens: [TOWN] };
    add({ ...base, id: `villager.${v.id}.hello`, label: 'First meeting', note: 'The first time the mage talks to them.' });
    add({ ...base, id: `villager.${v.id}.day`, label: 'By day', note: 'One line per talk, in order, then round again.', most: 8 });
    add({ ...base, id: `villager.${v.id}.evening`, label: 'In the evening', note: 'At home after 6 PM.' });
    add({ ...base, id: `villager.${v.id}.hurt`, label: 'While hurt', note: 'Said instead of anything else while they are injured.' });
    const feel = (s: 'wet' | 'muddy'): string => (v.feels[s] === 'likes' ? ' They like it, so it adds a little friendship once a day.' : v.feels[s] === 'dislikes' ? ' They dislike it.' : '');
    add({ ...base, id: `villager.${v.id}.wet`, label: 'Made wet by a spell', note: `Said over their head as a water spell soaks them.${feel('wet')}`, max: REMARK });
    add({ ...base, id: `villager.${v.id}.muddy`, label: 'Made muddy by a spell', note: `Said over their head as earth on a soaked villager turns it to mud.${feel('muddy')}`, max: REMARK });
    const takes = { good: 'something good', bad: 'a mistake of the mage\'s (they only ever laugh about those)', wonder: 'something strange' };
    for (const t of keysOf(takes)) add({ ...base, id: `villager.${v.id}.saw.${t}`, label: `On seeing ${takes[t]}`, note: 'Said over their head as they watch it happen.', max: REMARK });
    for (const t of keysOf(takes)) add({ ...base, id: `villager.${v.id}.takes.${t}`, label: `On hearing of ${takes[t]}`, note: 'Said over their head when another villager tells them.', max: REMARK });
  }

  // --- what they remember of the mage, and tell each other
  const TOLD = ['{who}', '{count}', '{teller}'];
  for (const d of DEEDS) {
    const section = 'Gossip', group = DEED_NAMES[d.id], tokens = TOLD.filter(t => t !== '{teller}' && (t !== '{who}' || d.about !== undefined) && (t !== '{count}' || 'noun' in d || d.about === 'monster'));
    add({ id: `gossip.${d.id}`, section, group, label: 'Told to another villager', note: 'Said over a villager\'s head as they pass the news on, whoever is telling it. A number in it grows with each telling. The second line, where there is one, is for the villager it was done to.', max: 64, most: 2, tokens });
    for (const v of VILLAGERS) {
      add({ id: `news.${d.id}.${v.id}`, section, group, label: `${v.name} to the mage`, who: v.name,
        note: `Once, the next time the mage talks to them. The first line is for one who saw it or worked it out, the second for one who was told ({teller} is who told them)${d.about === 'villager' ? ', and the third for when it was done to them' : ''}. With one line, it serves for all.${d.tone === 'bad' ? ' A mistake is only ever teased about.' : ''}`,
        max: TALK, most: d.about === 'villager' ? 3 : 2, tokens: [...tokens, '{teller}'] });
    }
  }

  // --- requests
  const askWords = new Set<string>();
  for (const r of ASKED) {
    const key = r.because?.words ?? r.id, who = nameOf(r.from);
    // rows that share their words are one entry
    if (askWords.has(key)) continue;
    askWords.add(key);
    const shared = { section: 'Asked because', group: `${who}: ${r.title}`, who }, id = `asked.${key}`, why = r.because ? DEED_NAMES[r.because.deed] : '';
    add({ ...shared, id: `${id}.title`, label: 'Title', note: `A request made because of something that happened (${why}). A few words for the quest log and the quest tracker.`, max: 24 });
    add({ ...shared, id: `${id}.note`, label: 'Entry in the log', note: 'Written about the villager: why they ask, and what to do.', max: 110 });
    add({ ...shared, id: `${id}.ask`, label: 'Asking, having seen it', note: 'What they say when they saw it themselves.', max: TALK, tokens: TOLD });
    add({ ...shared, id: `${id}.heard`, label: 'Asking, having been told', note: 'What they say when somebody told them ({teller}).', max: TALK, tokens: TOLD });
    add({ ...shared, id: `${id}.remind`, label: 'Reminder', note: 'What they say while it is open and not yet done.', max: TALK, tokens: TOLD });
    add({ ...shared, id: `${id}.thanks`, label: 'Thanks', note: 'What they say once it is done.', max: TALK });
  }
  for (const r of ALL_REQUESTS) {
    if (r.because) continue;
    const who = nameOf(r.from), how = r.source === 'board' ? 'pinned on the request board' : `asked by talking to ${who}`;
    // a daily job is one of the small ones the villagers post fresh each morning: it has no day of its own
    const section = r.daily ? 'Daily jobs' : 'Requests', group = r.daily ? `${who}: ${r.title}` : `Day ${r.day}: ${r.title}`;
    add({ id: `request.${r.id}.title`, section, group, label: 'Title', note: 'A few words for the board, the quest log and the quest tracker on screen.', max: 24 });
    add({ id: `request.${r.id}.note`, section, group, label: r.source === 'board' ? 'Note on the board' : 'Entry in the log', note: `${r.daily ? 'A small daily job that may come up on any morning from day 2' : `Opens on day ${r.day}`}, ${how}. ${r.source === 'board' ? 'Written by the villager, so it ends with their name.' : 'Written about the villager.'}`, max: 110 });
    add({ id: `request.${r.id}.ask`, section, group, label: 'Asking', who, note: r.source === 'talk' ? 'What they say to offer it.' : 'What they say if the mage talks to them before taking the note.', max: TALK, tokens: [TOWN] });
    add({ id: `request.${r.id}.remind`, section, group, label: 'Reminder', who, note: 'What they say while it is open and not yet done. A good place for a nudge toward a way to solve it.', max: TALK, tokens: [TOWN] });
    add({ id: `request.${r.id}.thanks`, section, group, label: 'Thanks', who, note: 'What they say once it is done.', max: TALK, tokens: [TOWN] });
    if (r.spoil) add({ id: `request.${r.id}.spoiled`, section, group, label: 'When the mage ruins it', who, note: r.spoil.tag ? `What they say when a ${r.spoil.tag} spell spoils the request.` : 'What they say when the tide covers what the job asked to keep dry.', max: TALK, tokens: [TOWN] });
  }

  // --- spells
  for (const s of SPELLS) add({ id: `spell.${s.id}.hint`, section: 'Spells', group: 'Grimoire hints', label: s.name, note: `Written in the grimoire, in quotes, when a villager or a request points at ${s.name} (${s.runes.join(' + ')}), until the mage casts it.`, max: 90 });

  // --- screens
  const naming = { section: 'Screens', group: 'Naming the town' };
  add({ ...naming, id: 'screen.name.title', label: 'Heading', note: 'The big line at the top of the naming screen.', max: 20 });
  add({ ...naming, id: 'screen.name.prompt', label: 'Line under the heading', note: 'Maren\'s question, repeated under the heading. The town has no name yet.', max: 44 });
  add({ ...naming, id: 'screen.name.help', label: 'Help line', note: 'Under the box the name is typed in. The arrows step through the offered names.', max: 46 });
  add({ ...naming, id: 'screen.name.confirm', label: 'Button', note: 'The button that takes the name.', max: 16 });
  add({ ...naming, id: 'toast.named', label: 'Toast once it is named', note: 'A short line that pops up at the top of the screen.', max: 32, tokens: [TOWN] });
  const week = { section: 'Screens', group: 'End of the week' };
  add({ ...week, id: 'screen.week.open', label: 'Button that opens it', note: 'On the defense night\'s own summary, in place of the usual button.', max: 14 });
  add({ ...week, id: 'screen.week.title', label: 'Heading', note: '{week} becomes first, second and so on.', max: 34, tokens: ['{week}', TOWN] });
  add({ ...week, id: 'screen.week.requests', label: 'Requests row', note: 'How many requests were done, of how many.', max: 30, tokens: ['{n}', '{of}'] });
  add({ ...week, id: 'screen.week.hearts', label: 'Friendship row', note: 'Hearts earned with all the villagers together.', max: 30, tokens: ['{n}'] });
  add({ ...week, id: 'screen.week.heartsLost', label: 'Friendship row, when a villager died', note: '{lost} is how many villagers died.', max: 42, tokens: ['{n}', '{lost}'] });
  add({ ...week, id: 'screen.week.spells', label: 'Spells row', note: 'Spells found so far, of all there are.', max: 30, tokens: ['{n}', '{of}'] });
  add({ ...week, id: 'screen.week.monsters', label: 'Monsters row', note: 'Monsters the mage has beaten this week.', max: 30, tokens: ['{n}'] });
  add({ ...week, id: 'screen.week.gold', label: 'Gold row', note: 'Gold earned this week.', max: 30, tokens: ['{n}'] });
  add({ ...week, id: 'screen.week.next', label: 'Button', note: '{n} is the day that starts next.', max: 16, tokens: ['{n}'] });
  add({ id: 'week.won', section: 'Screens', group: 'End of the week', label: 'The inn held', note: 'The closing lines of the page after a defense night that was won.', max: 44, most: 2, tokens: [TOWN] });
  add({ id: 'week.lost', section: 'Screens', group: 'End of the week', label: 'The inn fell', note: 'The closing lines of the page after a defense night that was lost.', max: 44, most: 2, tokens: [TOWN] });
  const garden = { section: 'Screens', group: 'The garden', max: 60 };
  const gardenNote = 'A short line that pops up at the top of the screen when the interact key is pressed at a garden plot and there is nothing to do there.';
  add({ ...garden, id: 'garden.seeds', label: 'An empty plot, and no seeds', note: `${gardenNote} The store sells seeds.` });
  add({ ...garden, id: 'garden.dry', label: 'A crop that has not been watered today', note: `${gardenNote} It should point at a water spell.` });
  add({ ...garden, id: 'garden.growing', label: 'A watered crop that is not ripe yet', note: gardenNote });
  add({ ...garden, id: 'garden.full', label: 'No room for another plot', note: 'Pops up at the top of the screen when an earth spell would make a plot and the garden already has as many as it can hold.' });
  const growing = { section: 'Town', group: 'The growing town' }, top = 'Pops up at the top of the screen';
  for (const id of [...HOMES.map(h => h.id), ...NEWCOMERS.map(n => n.building)]) {
    add({ ...growing, id: `growth.laid.${id}`, label: `Stones laid: ${id}`, note: `${top}: the stones for this building have been laid, and wait for the mage's spells.`, max: 60 });
  }
  add({ ...growing, id: 'growth.stones', label: 'A load of stone arrives', note: `${top} once enough requests are finished. The mage uses it to choose whose home is built in stone.`, max: 60 });
  add({ ...growing, id: 'growth.lay.title', label: 'The choice of whose home is next', note: 'The heading over the list of homes.', max: 24 });
  add({ ...growing, id: 'growth.lay.button', label: 'Its button', note: 'Gives the load of stone to the chosen home.', max: 16 });
  add({ ...growing, id: 'growth.lay.cat', label: 'The inn has to wait', who: 'Maren', note: "In place of what Maren says of her new inn, while Wick's cat is stuck on its roof.", max: 64 });
  for (const h of HOMES) add({ ...growing, id: `growth.${h.id}.offer`, label: `What the new ${h.id} will do`, who: nameOf(h.owner), note: 'Beside the picture of the house, in the choice of whose home is next. Its owner is speaking.', max: 76 });
  add({ ...growing, id: 'growth.travellers', label: 'The travellers arrive', note: `${top} once two homes are stone.`, max: 60 });
  for (const b of [...HOMES.map(h => h.boon), ...NEWCOMERS.map(n => n.boon)]) {
    if (b.id !== 'way') add({ ...growing, id: `growth.woke.${b.id}`, label: `A building wakes: ${b.id}`, note: `${top} when a spell wakes this building's magic for the day: what it does.`, max: 60 });
  }
  for (const el of keysOf(WAYS)) add({ ...growing, id: `growth.way.${el}`, label: `The way gate, lit with ${el}`, note: `${top}: where the gate leads now.`, max: 60 });
  add({ ...growing, id: 'growth.bathed', label: 'Out of the bath', note: `${top} after a dip in the hot pool: what it did.`, max: 60 });
  add({ ...growing, id: 'growth.hill', label: 'The hill is clear', note: `${top} when the last overgrown patch by the tower is cleared.`, max: 60 });
  add({ ...growing, id: 'growth.choose.title', label: 'The choice between the travellers', note: 'The heading over the two of them.', max: 24 });
  add({ ...growing, id: 'growth.choose.stay', label: 'Its button', note: 'On the traveller picked: they start to build. The other one builds after them.', max: 14 });
  for (const n of NEWCOMERS) {
    add({ ...growing, id: `growth.${n.id}.offer`, label: `${n.name} says what they would build`, who: n.name, note: 'On their card in the choice between the travellers.', max: 84 });
    add({ ...growing, id: `growth.${n.id}.next`, label: `${n.name}, waiting for a turn`, who: n.name, note: 'Over their head when the mage talks to them while the other traveller builds first.', max: REMARK });
    add({ ...growing, id: `growth.${n.id}.site`, label: `${n.name}, while it is being built`, who: n.name, note: 'Over their head when the mage talks to them.', max: REMARK });
    add({ ...growing, id: `growth.${n.id}.home`, label: `${n.name}, once it stands`, who: n.name, note: 'Over their head when the mage talks to them. It should hint at the spells it answers to.', max: REMARK });
  }
  return out;
}

/** How long a line is once the game has filled it in: the longest town name stands in for `{town}`. */
export const shownLength = (text: string): number => text.split(TOWN).join('M'.repeat(NAME_MAX)).length;

/**
 * Everything wrong with a script, as sentences: an entry missing or unknown, too many or too few lines, a line
 * too long for its place or empty, a fill-in word used where the game does not fill it in. Empty if it is sound.
 */
export function checkScript(script: Record<string, readonly string[]>): string[] {
  const problems: string[] = [], known = scriptCatalogue();
  for (const id of Object.keys(script)) if (!known.some(e => e.id === id)) problems.push(`"${id}" is not an entry the game reads`);
  for (const e of known) {
    const entry = script[e.id];
    if (!Array.isArray(entry)) { problems.push(`"${e.id}" is missing`); continue; }
    if (entry.length < e.min) problems.push(`"${e.id}" needs at least ${e.min} line${e.min === 1 ? '' : 's'}`);
    if (entry.length > e.most) problems.push(`"${e.id}" has ${entry.length} lines and room for ${e.most}`);
    entry.forEach((text, i) => {
      const where = `"${e.id}" line ${i + 1}`;
      if (typeof text !== 'string' || !text.trim()) { problems.push(`${where} is empty`); return; }
      if (text !== text.trim()) problems.push(`${where} starts or ends with a space`);
      if (shownLength(text) > e.max) problems.push(`${where} is ${shownLength(text)} characters and has room for ${e.max}`);
      for (const token of text.match(/\{[^}]*\}|\[[^\]]*\]/g) ?? []) if (!e.tokens.includes(token)) problems.push(`${where} uses ${token}, which the game does not fill in there`);
    });
  }
  const names = script['names.town'] ?? [];
  names.forEach(n => { if (n.length < NAME_MIN) problems.push(`the town name "${n}" is too short`); });
  if (new Set(names).size !== names.length) problems.push('a town name is offered twice');
  return problems;
}
