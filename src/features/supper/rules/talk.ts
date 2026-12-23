// What is said at the table. The first supper is the last scene of the story and is always the same but for who is there. At every
// later one the story opens it, up to two villagers bring up what they saw or heard him do (the same lines they would say
// by day, talk.ts), some of them talk something over (CHATS), and the story closes it. All of it is the script's.
import { villagerRow } from '../../../game/data/villagers';
import { lines } from '../../../game/script';
import { told } from '../../../game/story';
import { fill } from '../../../game/script';
import { newsTalk } from '../../../game/talk';
import type { World } from '../../../game/world';
import type { TableLine } from './events';
import { guest, guests, hostOf } from './reading';
import { CHATS, FIRST, NEWS } from './tables';

/** The names of those who died, as one would say them. */
export function lostNames(world: World): string {
  const names = Object.entries(world.villagers.byId).flatMap(([id, v]) => (v.dead ? [villagerRow(id)?.name ?? id] : []));
  return names.length < 2 ? names[0] ?? '' : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1] ?? ''}`;
}

export function firstSupper(world: World): TableLine[] {
  const who = lostNames(world), host = hostOf(world), out: TableLine[] = [];
  for (const l of FIRST) {
    if (l.id === 'lost' && !who) continue;
    const by = l.by === 'host' ? host ?? null : l.by;
    if (by !== null && !guest(world, by)) continue;
    for (const text of lines(`supper.first.${l.id}`)) out.push({ by, text: told(world, fill(text, { who })) });
  }
  return out;
}

/** (It moves on what is talked over next, and what news has been told.) */
export function laterSupper(world: World): TableLine[] {
  const s = world.supper, out: TableLine[] = [], tell = (text: string): string => told(world, text);
  const oneOf = (id: string): string => { const all = lines(id); return all[s.been % all.length] ?? ''; };
  out.push({ by: null, text: tell(oneOf('supper.opens')) });
  // whoever sits first in the round changes from night to night, so the same two do not always have the word
  const here = guests(world), from = here.length ? s.been % here.length : 0;
  let news = 0;
  for (const a of [...here.slice(from), ...here.slice(0, from)]) {
    const text = news < NEWS ? newsTalk(world, a.id) : null;
    if (text !== null) { out.push({ by: a.id, text: tell(text) }); news++; }
  }
  for (let i = 0; i < CHATS.length; i++) {
    const c = CHATS[(s.chat + i) % CHATS.length];
    if (!c || !c.by.every(id => guest(world, id))) continue;
    s.chat = (s.chat + i + 1) % CHATS.length;
    lines(`supper.chat.${c.id}`).forEach((text, n) => { out.push({ by: c.by[n] ?? null, text: tell(text) }); });
    break;
  }
  out.push({ by: null, text: tell(oneOf('supper.closes')) });
  return out;
}
