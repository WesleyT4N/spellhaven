// The dev tools of supper in the square: a script command that brings a supper's day, the snapshots a preview opens in, and its
// lines for the script editor.
import { entryOf } from '../../../dev/scriptEntry';
import { newWorld } from '../../../game/world';
import type { FeatureTools } from '../../kinds';
import { EndingOverlay } from '../look/ending';
import { newSupper } from '../rules/reading';
import { CHATS, FIRST, TABLE } from '../rules/tables';

const READY = 'teach; give potion-blue 6; give potion-red 6';
const STAGES = ['first', 'later', 'off'] as const;
/** Who a preview takes the host to be. */
const HOST = 'maren';
/** What a line of an entry is for, by the entry. */
const FIRST_NOTES: Readonly<Record<string, string>> = {
  opens: 'The story opens it, over the whole table.', sit: 'Whoever asked him gives him his place.', wick: 'Wick asks whether it is really over.', isolde: 'Isolde, of the four stones that fed the shield and are lanterns now.',
  tobin: 'Tobin, of his gate.', lost: 'Only if somebody of the town died on a defense night. {who} is their name, or names.', fen: 'Fen drinks to the last mage and to the player.', every: 'Why there is supper every third night from now on.', closes: 'The story closes it, over the square from above. The last page follows.',
};
const GROUP = { section: 'Story', group: 'Supper in the square' } as const;
const LINE = { ...GROUP, max: 120, tokens: ['{town}', '{name}'] };

export const supperTools: FeatureTools = {
  commands: {
    supper: { takes: '<first|later|off>', does: 'the queen is gone and today there is supper in the square: the first one, one later on (he has been to three), or none for good (an edit)', run: ({ a, line }, out) => {
      const stage = STAGES.find(s => s === a);
      if (!stage) throw new Error(`"${line}": supper is one of ${STAGES.join(', ')}`);
      out.edit(w => {
        w.supper = newSupper();
        if (stage === 'off') return;
        w.defense.over = true;
        w.siege = { phase: 'over', shown: true, wait: 0 };
        w.duel.phase = 'over';
        w.supper.first = w.time.day;
        if (stage === 'later') Object.assign(w.supper, { first: Math.max(1, w.time.day % 3 || 3), asked: true, been: 3 });
      });
    } },
  },
  recipes: [
    // a few steps from Maren the morning after; at the square as the table is about to come out; at the table with the bell rung; and a later evening
    { id: 'supper-asks', topic: 'queen', label: 'Ending: asked to supper', from: 'day-8', script: `${READY}; way 1; supper first; area town; clock 10:00; tp 25.6 17; face n; mana 999` },
    { id: 'supper-lamps', topic: 'queen', label: 'Ending: the table comes out', from: 'day-8', script: `${READY}; way 1; supper first; area town; clock 16:55; tp 27 19.5; face n; mana 999` },
    { id: 'supper-first', topic: 'queen', label: 'Ending: the last scene', from: 'day-8', script: `${READY}; way 1; supper first; area hill; clock 17:10; wait 2; clock 18:00; wait 2; area town; tp 27.6 17.4; face n; mana 999` },
    { id: 'supper-later', topic: 'queen', label: 'Supper, some days later', from: 'day-8', script: `${READY}; way 1; supper later; area hill; clock 17:10; wait 2; clock 18:00; wait 2; area town; tp 27.6 17.4; face n; mana 999` },
  ],
  script: () => [
    entryOf({ ...LINE, id: 'supper.asks', label: 'He is asked to the first one', who: 'A villager', note: 'A cutscene, the day everybody is out of the inn after the queen is gone. Maren says it, or whoever of the town lives if she does not. One page at a time.', min: 2, most: 5 }),
    entryOf({ ...GROUP, id: 'supper.laid', label: 'The table comes out', note: 'At the top of the screen at 5 PM on a day with supper in the square.', max: 66 }),
    entryOf({ ...GROUP, id: 'supper.ready', label: 'Supper is ready', note: 'At the top of the screen as the bell rings for it.', max: 66 }),
    ...FIRST.map(l => entryOf({ ...LINE, id: `supper.first.${l.id}`, label: `The first supper: ${l.id}`, note: `The last scene of the story, in this order. ${FIRST_NOTES[l.id] ?? ''}`, most: 3, tokens: l.id === 'lost' ? ['{who}', ...LINE.tokens] : LINE.tokens })),
    entryOf({ ...LINE, id: 'supper.opens', label: 'A later supper begins', note: 'The story opens each supper after the first. One of these a night, in order, then round again.', min: 2, most: 8 }),
    ...CHATS.map(t => entryOf({ ...LINE, id: `supper.chat.${t.id}`, label: `They talk: ${t.id}`, note: `Said at a later supper, one of these talks a night. Line by line: ${t.by.map(id => id.charAt(0).toUpperCase() + id.slice(1)).join(', ')}.`, min: t.by.length, most: t.by.length })),
    entryOf({ ...LINE, id: 'supper.closes', label: 'A later supper ends', note: 'The story closes each supper after the first. One of these a night, in order, then round again.', min: 2, most: 8 }),
    entryOf({ ...GROUP, id: 'supper.page.today', label: 'The day\'s page: today', note: 'On the page a new day opens with, on the day of a supper.', max: 44 }),
    entryOf({ ...GROUP, id: 'supper.page.tomorrow', label: 'The day\'s page: tomorrow', note: 'The same, the day before one.', max: 44 }),
    entryOf({ ...GROUP, id: 'supper.page.days', label: 'The day\'s page: in some days', note: 'The same, further ahead. {n} is the number of days.', max: 44, tokens: ['{n}'] }),
    entryOf({ ...GROUP, id: 'supper.end.line', label: 'The last page: thank you', note: 'The last page of the story, under the game\'s name, after the first supper.', max: 60, tokens: ['{town}', '{name}'] }),
    entryOf({ ...GROUP, id: 'supper.end.button', label: 'The last page: its button', note: 'Goes back to the game, which goes on.', max: 18 }),
  ],
  preview(id) {
    if (!id.startsWith('supper.')) return null;
    const [, family = '', key = ''] = id.split('.');
    if (family === 'end') return () => new EndingOverlay({ cut: null }, newWorld(1), { ...TABLE, zoom: 1, pitch: 36, turn: 0 }, () => undefined);
    if (family === 'asks') return { by: () => HOST };
    if (family === 'first') { const by = FIRST.find(l => l.id === key)?.by ?? null; return { by: () => (by === 'host' ? HOST : by) }; }
    if (family === 'chat') return { by: i => CHATS.find(t => t.id === key)?.by[i] ?? null };
    return family === 'opens' || family === 'closes' ? 'page' : 'toast';
  },
};
