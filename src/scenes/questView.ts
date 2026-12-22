// The quest tracker: one quest at a time, on a parchment panel top right under the clock. It is the request the
// player chose to follow in the quest log (trackedRequest), or else the story's goal, marked with the same gold
// marker that floats over what it points at, or else, with no goal today, the first request he has taken. A
// request with several parts shows how far along it is. When the quest on show is done it stays a moment with a
// seal on it, fading, before the next takes its place. The panel reads the World; that moment (QuestTracker)
// belongs to the play scene, like the toasts, and is not saved.
import { sprite, view, type Ctx } from '../engine/gfx';
import { STEP_HZ } from '../game/clock';
import type { GameEvent } from '../game/events';
import { requestProgress, takenRequests, trackedRequest } from '../game/requests';
import type { RequestRow } from '../game/data/requests';
import { objective } from '../game/story';
import type { World } from '../game/world';
import { clockBottom } from './day';
import { nightPanels } from './defenseView';
import { hudPart } from './hudParts';
import { objectiveText } from './storyView';
import { icon, label, panel, uiFont, type Rect } from './ui';

/** The quest on show. `key` tells one quest from another ('story:<beat>' or 'request:<id>'); `count` is "2/6" for a request with several parts. */
export interface Quest { key: string; kind: 'story' | 'request'; title: string; count?: string }

const MARKER = 'ui/story/marker.png';
/** How long a quest just done stays, in steps, and the last part of that it spends fading. */
const DONE_STEPS = 2 * STEP_HZ, FADE_STEPS = 0.6 * STEP_HZ;
const H = 26, PAD_X = 8, ICON_W = 17, COUNT_GAP = 10, MIN_W = 96;
const font = (): string => uiFont(16);

function requestQuest(world: World, row: RequestRow): Quest {
  const p = requestProgress(world, row.id), q: Quest = { key: `request:${row.id}`, kind: 'request', title: row.title };
  if (p.of > 1) q.count = `${p.done}/${p.of}`;
  return q;
}

/** The quest the tracker follows now, or null when there is nothing to do. `tracked` stands in for the World's choice (the quest log's, before the World has heard of it). */
export function currentQuest(world: World, tracked = world.requests.tracked): Quest | null {
  const chosen = tracked === world.requests.tracked ? trackedRequest(world) : takenRequests(world).find(r => r.id === tracked);
  if (chosen) return requestQuest(world, chosen);
  const o = objective(world);
  if (o) return { key: `story:${o.beat}`, kind: 'story', title: objectiveText(o).goal };
  const first = takenRequests(world)[0];
  return first ? requestQuest(world, first) : null;
}

/** The quest on show a moment ago, held while it shows as done. */
export class QuestTracker {
  done: { quest: Quest; t: number } | null = null;
  private shown: { quest: Quest; day: number } | null = null;

  /**
   * After each step: the quest on show was done if its request paid out, or the story moved on from its goal within
   * the day. Says which kind of quest was just done, if one was: a story goal is heard as a request done is (the
   * request's own event already makes that sound).
   */
  update(world: World, events: readonly GameEvent[]): Quest['kind'] | null {
    let ended: Quest['kind'] | null = null;
    const was = this.shown, now = currentQuest(world);
    if (was && was.quest.key !== now?.key) {
      const id = was.quest.key.slice(was.quest.kind.length + 1);
      const finished = was.quest.kind === 'request'
        ? events.some(e => e.type === 'request-done' && e.request === id)
        // a day's goals end with the day, done or not: a goal that went with the night is not shown as done
        : was.day === world.time.day && objective(world)?.beat !== id;
      if (finished) { this.done = { quest: was.quest, t: 0 }; ended = was.quest.kind; }
    }
    this.shown = now ? { quest: now, day: world.time.day } : null;
    if (this.done && ++this.done.t >= DONE_STEPS) this.done = null;
    return ended;
  }
}

/** What the panel shows: the quest just done while it fades, else the current one. */
function onShow(world: World, tracker?: QuestTracker): { quest: Quest; alpha: number; done: boolean } | null {
  const d = tracker?.done;
  if (d) return { quest: d.quest, alpha: Math.min(1, (DONE_STEPS - d.t) / FADE_STEPS), done: true };
  const q = currentQuest(world);
  return q ? { quest: q, alpha: 1, done: false } : null;
}

/** The panel's place: right edge under the clock, as wide as its line; under the night's panels where a long line would run into them. */
function box(c: Ctx, world: World, q: Quest): { x: number; y: number; w: number; h: number } {
  c.font = font();
  const w = Math.ceil(Math.max(MIN_W, PAD_X * 2 + ICON_W + c.measureText(q.title).width + (q.count ? COUNT_GAP + c.measureText(q.count).width : 0)));
  const x = view.w - 8 - w, night = nightPanels(world);
  return { x, y: night && x < night.x + night.w + 3 ? Math.max(clockBottom() + 4, night.y + night.h + 3) : clockBottom() + 4, w, h: H };
}

/** The panel's place while there is a quest in it. */
export function questBox(c: Ctx, world: World, tracker?: QuestTracker): Rect | null {
  const s = onShow(world, tracker);
  return s && box(c, world, s.quest);
}

/** The panel and its icon. The words are drawn by drawQuestText. */
export function drawQuest(c: Ctx, world: World, tracker?: QuestTracker): void {
  const s = onShow(world, tracker);
  if (!s) return;
  hudPart('quest');
  const b = box(c, world, s.quest), x = b.x + PAD_X - 1, y = b.y + Math.round((H - 13) / 2);
  c.globalAlpha = s.alpha;
  panel(c, 'panel_parchment', b);
  if (s.done) icon(c, 'icon_seal', x, y);
  else if (s.quest.kind === 'story') sprite(c, MARKER, x, y);
  else icon(c, 'icon_pin', x + 1, y + 2);
  c.globalAlpha = 1;
}

export function drawQuestText(c: Ctx, world: World, tracker?: QuestTracker): void {
  const s = onShow(world, tracker);
  if (!s) return;
  hudPart('quest');
  const b = box(c, world, s.quest), y = b.y + 17;
  c.globalAlpha = s.alpha;
  label(c, s.quest.title, b.x + PAD_X + ICON_W, y, { color: s.done ? 'text_muted' : 'text' });
  if (s.quest.count && !s.done) label(c, s.quest.count, b.x + b.w - PAD_X, y, { align: 'right', color: 'text_muted' });
  c.globalAlpha = 1;
}
