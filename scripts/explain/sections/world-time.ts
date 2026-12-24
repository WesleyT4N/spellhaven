// "World and time": the day, the places, the ground and the tide. Tab "World and time" of the shareable doc.
import { TILE } from '../../../src/game/area';
import { clockText } from '../../../src/game/calendar';
import { alone, note, over, press, scene, spell, while_ } from '../cuts';
import type { Section } from '../section';
import { ease, H, mix, W } from '../shot';

const place = (area: string, more: string): string => `day 1; teach; unwild; area ${area}; clock 10:00; ${more}; wait 2`;

export const worldTime: Section = {
  id: 'world-time', title: 'World and time', tab: 'World and time',
  pages: ['day-loop.md', 'areas.md', 'tide.md', 'land.md', 'saves.md'],
  scenes: [
    scene({
      say: 'A day in Spellhaven runs from six in the morning until one at night, and takes about eight minutes to play.',
      cuts: [{
        setup: 'day 1; area town; clock 6:00; tp 22.5 16.5; face s; wait 2',
        // a whole day in the time the line takes: the clock is moved on, and the town keeps living in it
        each: (s, t) => { s.world.time.minutes = Math.max(s.world.time.minutes, 360 + Math.floor(ease(t, 0.8, s.secs - 1.6) * 1130)); },
        look: s => ({ x: s.world.mage.x, y: s.world.mage.y - 40, h: 14, zoom: 1.02 }),
      }],
      over: s => { note(s, { x: W / 2, y: 60 }, clockText(s.world.time.minutes, 10), 1, { size: 44 }); },
    }),
    scene({
      say: "The world is a handful of places: the town, the tower's hill, the forest, the beach, the mountain, and the mine inside it. Each is a grid of tiles with things standing on it.",
      cuts: [
        { setup: place('town', 'tp 22 20; face n'), keys: () => ({ y: -1 }) },
        { on: "tower's", setup: place('hill', 'tp 22.4 16.2; face w'), keys: () => ({ x: -0.7, y: -0.7 }) },
        { on: 'forest', setup: place('forest', 'tp 26 11.8; face w'), keys: () => ({ x: -1 }) },
        { on: 'beach', setup: place('beach', 'tp 24 9; face s'), keys: () => ({ y: 1 }) },
        { on: 'mountain', setup: `day 4; floor 5; ${place('mountain', 'clock 9:00; tp 10 9.6; face n')}`, keys: () => ({ y: -1 }) },
        { on: 'mine', setup: 'day 4; floor 3; teach; wait 40' },
        { on: 'each', setup: place('town', 'tp 22 17.5; face s') },
      ],
      over: (s, i) => {
        if (i < 6) { note(s, { x: W / 2, y: H - 70 }, ['the town', "the tower's hill", 'the forest', 'the beach', 'the mountain', 'the mine'][i] ?? '', i > 0 ? 1 : while_(s, ['town']), { size: 40 }); return; }
        // the tiles, drawn where they lie
        const k = while_(s, ['grid']), m = s.world.mage, tx = Math.floor(m.x / TILE), ty = Math.floor(m.y / TILE), c = s.c;
        c.save(); c.globalAlpha = 0.6 * k; c.strokeStyle = '#fff6e6'; c.lineWidth = 2; c.beginPath();
        for (let x = tx - 16; x <= tx + 16; x++) { const a = s.spot(x * TILE, (ty - 12) * TILE), b = s.spot(x * TILE, (ty + 8) * TILE); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); }
        for (let y = ty - 12; y <= ty + 8; y++) { const a = s.spot((tx - 16) * TILE, y * TILE), b = s.spot((tx + 16) * TILE, y * TILE); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); }
        c.stroke(); c.restore();
      },
    }),
    scene({
      say: 'The ground itself can change. Tall grass catches fire, and the wind carries it along. Dig a ditch with earth, and the fire stops there.',
      cuts: [
        { setup: 'day 2; area forest; teach; regrow; clock 13:00; tp 27.6 11.8; face e; mana 100; wait 2', ready: alone, keys: press(spell(70, ['fire'])), look: (_, t) => ({ x: (28.6 + Math.min(4, t * 0.5)) * TILE, y: 11.6 * TILE, h: 14, zoom: 1.12 }) },
        { on: 'dig', setup: 'day 2; area forest; teach; regrow; clock 13:00; tp 29.4 11.8; face e; mana 100; wait 2', ready: alone, keys: press({ ...spell(2, ['earth'], 'bolt'), 66: { x: 0.7, y: -0.7 }, ...spell(68, ['fire']) }), look: () => ({ x: 31.4 * TILE, y: 11.4 * TILE, h: 14, zoom: 1.25 }) },
      ],
      tail: 2,
    }),
    scene({
      say: 'The tide runs by the same clock. Low at six in the morning, high at seven in the evening. A wall of earth holds the water back.',
      cuts: [
        { setup: 'day 2; area beach; clock 6:00; tp 22 15.4; face s; wait 2', each: s => { const k = ease(s.t, s.at('low') + 0.6, s.at('evening') - s.at('low')); s.world.time.minutes = Math.max(s.world.time.minutes, Math.round(mix(360, 1140, k))); }, look: () => ({ x: 22 * TILE, y: 16.4 * TILE, zoom: 1 }) },
        { on: 'wall', setup: 'day 4; area beach; teach; clock 13:00; job daily-nets; tp 36 16.2; face s; mana 999; wait 2', ready: alone, keys: press(spell(6, ['earth'], 'wall')), each: (s, t) => { if (t > 1.2) s.world.time.minutes = Math.max(s.world.time.minutes, Math.round(mix(780, 1130, ease(t, 1.2, 2.2)))); }, look: () => ({ x: 35.6 * TILE, y: 16.2 * TILE, zoom: 1.35 }) },
      ],
      over: s => { note(s, { x: W / 2, y: 60 }, clockText(s.world.time.minutes, 10), 1, { size: 40 }); },
    }),
    scene({
      say: 'Go to bed, and a new day starts. What you planted has grown, the herbs are back, and the whole world is saved.',
      cuts: [
        { setup: 'day 4; unwild; plot 12 15; plot 13 15 herb 1; plot 14 15 shroom 2; plot 12 16 herb 1; plot 13 16 herb 1; plot 14 16 shroom 2; area tower; clock 22:30; tp 6.4 7.2; face e; wait 2', keys: n => (n < 14 ? { x: 1 } : {}) },
        { on: 'starts', setup: 'day 5; unwild; clock 6:10; plot 12 15 herb; plot 13 15 herb; plot 14 15 shroom; plot 12 16 herb; plot 13 16 shroom; plot 14 16 herb; area hill; tp 13.5 17.6; face n; wait 2', look: () => ({ x: 13.6 * TILE, y: 16.6 * TILE, h: 10, zoom: 1.35 }) },
        { on: 'grown', setup: 'day 5; unwild; clock 6:10; plot 12 15 herb 3; plot 13 15 herb 3; plot 14 15 shroom 3; plot 12 16 herb 3; plot 13 16 shroom 3; plot 14 16 herb 3; area hill; tp 13.5 17.6; face n; wait 2', look: () => ({ x: 13.6 * TILE, y: 16.6 * TILE, h: 10, zoom: 1.35 }) },
        { on: 'herbs', setup: 'day 5; area forest; clock 6:20; tp 12 12; face e; wait 2', keys: () => ({ x: 1 }) },
      ],
      over: (s, i) => { if (i === 3) over(s, { x: s.world.mage.x, y: s.world.mage.y, h: 50 }, 'save', [{ text: `day ${s.world.time.day}`, lit: true }], while_(s, ['whole']), 90); },
    }),
  ],
};
