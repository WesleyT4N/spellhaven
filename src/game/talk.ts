// What villagers say. Stream C (villagers and talk) owns this file: the line a villager says when the interact key
// reaches them, and the remark they make when a spell leaves them Wet or Muddy. Either can add friendship.
//
// It lives apart from villagers.ts because a line can come from the story or from a request, and both of those
// read the villagers (hearts, who is alive): kept in villagers.ts, talking would close a loop with each of them.
import { alive } from './actors';
import { isSoaked, villagerRow } from './data/villagers';
import { eventsOf, type GameEvent } from './events';
import { requestTalk } from './requests';
import { happening, newsLine } from './memory';
import { lines } from './script';
import { storyTalk, told } from './story';
import { addFriendship, CHAT_POINTS, facingToward, injured, isEvening, villagerActor } from './villagers';
import type { World } from './world';
import { must } from '../must';

// --- remarks -------------------------------------------------------------------------------------------------

/**
 * Called by stepWorld right before stepVillagers. A spell left a villager Wet or Muddy this step (a 'state-changed' from stepStates' landing, not a wearing off):
 * they say their line for it over their head ('villager-remark'), and a state they like adds a little friendship,
 * once a day. Being made Wet again while Wet says nothing.
 */
export function stepRemarks(world: World, events: GameEvent[]): void {
  for (const e of eventsOf(events, 'state-changed')) {
    if (e.why === 'wore-off' || !isSoaked(e.to)) continue;
    const row = villagerRow(e.actor), rec = world.villagers.byId[e.actor];
    if (!row || !rec || rec.dead) continue;
    const feels = row.feels[e.to] ?? 'remarks';
    events.push({ type: 'villager-remark', villager: row.id, line: told(world, e.to === 'wet' ? row.talk.wet : row.talk.muddy), state: e.to, feels, x: e.x, y: e.y });
    if (feels === 'likes' && rec.likedDay !== world.time.day) {
      rec.likedDay = world.time.day;
      addFriendship(world, events, row.id, CHAT_POINTS);
    }
  }
}

// --- news -----------------------------------------------------------------------------------------------------

/**
 * What a villager has to say to the mage about something he did: the newest thing they know and have not yet brought
 * up. The script's entry `news.<deed>.<villager>` has a line for one who saw it, one for one who was told, and for
 * a deed done to somebody, one for that somebody.
 */
export function newsTalk(world: World, villager: string): string | null {
  if (!world.memory.gossips) return null;
  // the last thing to happen, whenever they came to hear of it
  const k = (world.memory.knows[villager] ?? []).filter(o => !o.said).sort((a, b) => b.id - a.id)[0], h = k && happening(world, k.id);
  if (!k || !h) return null;
  // the newest is what they talk about, and older news is old hat after it
  for (const o of world.memory.knows[villager] ?? []) o.said = true;
  const said = lines(`news.${h.deed}.${villager}`);
  const text = (h.about === villager ? said[2] : world.villagers.byId[k.from] ? said[1] : undefined) ?? said[0];
  return text === undefined ? null : newsLine(text, h, k);
}

// --- talking -------------------------------------------------------------------------------------------------

/**
 * Called by stepWorld right after stepInteract. If the interact key reached a villager, they turn to the mage and
 * say a line ('talk'), and the first talk of each day adds a little friendship.
 */
export function stepTalk(world: World, events: GameEvent[]): void {
  for (const e of eventsOf(events, 'interact')) {
    if (e.target.kind !== 'actor') continue;
    const row = villagerRow(e.target.id), rec = world.villagers.byId[e.target.id];
    const a = row && villagerActor(world, row);
    if (!row || !rec || rec.dead || !a || !alive(a)) continue;
    a.dir = facingToward(world.mage.x - a.x, world.mage.y - a.y) ?? a.dir;
    let line: string;
    // K: the story comes first, when it has something for them to say (story.ts)
    const story = storyTalk(world, events, row.id);
    // once they have met, a request comes before small talk: handing in, thanks, asking, a reminder (requests.ts)
    const request = !story && !injured(a) && rec.met ? requestTalk(world, events, row.id) : null;
    // what they have seen the mage do, or been told he did: before a reminder, the time of day and small talk
    const news = !story && !injured(a) && rec.met && (!request || request.about === 'remind') ? newsTalk(world, row.id) : null;
    // the villagers who have a first job for him ask it as they meet him (story.ts, LESSONS)
    const first = !story && !injured(a) && !rec.met && world.story.guided ? requestTalk(world, events, row.id) : null;
    const asked = first ?? (news === null ? request : null);
    if (story) line = must(story[0], 'a story line');
    else if (injured(a)) line = row.talk.hurt;
    else if (!rec.met) line = row.talk.hello;
    else if (asked) line = asked.line;
    else if (news !== null) line = news;
    else if (isEvening(world)) line = row.talk.evening;
    else { const day = world.defense.over ? row.talk.peace : row.talk.day; line = must(day[rec.talks++ % day.length], `a day line of ${row.id}`); }
    rec.met = true;
    // any line of the script may name the town and the mage
    line = told(world, line);
    events.push(first ? { type: 'talk', villager: row.id, line, more: [told(world, first.line)], request: first.request, about: first.about }
      : asked ? { type: 'talk', villager: row.id, line, request: asked.request, about: asked.about }
      : story && story.length > 1 ? { type: 'talk', villager: row.id, line, more: story.slice(1) } : { type: 'talk', villager: row.id, line });
    if (rec.talkedDay !== world.time.day) {
      rec.talkedDay = world.time.day;
      addFriendship(world, events, row.id, CHAT_POINTS);
    }
  }
}
