// "Scenes and input": what is on the screen, and how a press gets to the rules. Tab "Scenes and input" of the shareable doc.
import { knows, note, press, scene, sheet, strip, while_ } from '../cuts';
import type { Section } from '../section';
import { H, W } from '../shot';

const TOWN = 'day 4; area town; teach; job maren-hearth; job wick-cat; give herb 6; give shroom 4; give potion-red 2; clock 10:00; tp 21.6 20.6; face n; mana 80; wait 2';
const HILL = 'area forest; teach; clock 11:00; tp 25.5 11.8; face w; mana 100; calm; monster bramble-imp 21.6 11.8; wait 2';

export const scenesInput: Section = {
  id: 'scenes-input', title: 'Scenes and input', tab: 'Scenes and input',
  pages: ['scenes.md', 'input.md', 'settings.md'],
  scenes: [
    scene({
      say: 'Everything on the screen belongs to a scene. The title is one. The game you play is another. Only one runs at a time.',
      cuts: [
        { setup: TOWN, keys: n => (n < 90 ? { y: -1 } : { x: 1 }), hud: 1 },
        { on: 'title', ready: s => { s.hook.title(); }, shown: true },
        { on: 'game', setup: TOWN, keys: n => (n < 90 ? { y: -1 } : { x: 1 }), hud: 1 },
      ],
      over: (s, i) => { note(s, { x: W / 2, y: H - 70 }, i === 1 ? 'TitleScene' : 'PlayScene', while_(s, ['scene']), { size: 40 }); },
    }),
    scene({
      say: 'Menus lie on top, in a stack: your bag, the quest log, the spell book. While one is open the world stands still, and the top one gets your keys.',
      cuts: [
        { setup: TOWN, keys: n => (n < 90 ? { y: -1 } : { x: 1 }), hud: 1 },
        { on: 'bag', ready: s => { s.hook.bag(); }, hud: 1 },
        { on: 'quest', ready: s => { s.hook.ui({ cancel: true }); s.hook.requests(); }, hud: 1 },
        { on: 'spell', ready: s => { s.hook.ui({ cancel: true }); knows(s); s.hook.grimoire(); }, hud: 1 },
      ],
      over: s => { note(s, { x: W / 2, y: H - 40 }, `the World: step ${s.world.step}`, while_(s, ['world']), { size: 32 }); },
    }),
    scene({
      say: 'Keys, a mouse or a finger all turn into the same small note: what you want this step. Walk left. Fire. Cast. The rules never know which one you used.',
      cuts: [
        { setup: HILL, keys: () => ({}) },
        { on: 'walk', keys: press({ 40: { lock: true } }, n => (n < 36 ? { x: -1 } : {})) },
        { on: 'fire', keys: press({ 2: { rune: 0 } }) },
        { on: 'cast', keys: press({ 2: { cast: true } }) },
      ],
      over: s => {
        const lit = (from: string, to?: string): boolean => s.t > s.at(from) - 0.08 && (to === undefined || s.t < s.at(to) - 0.08);
        strip(s, [{ on: ['keys'], text: 'keys' }, { on: ['mouse'], text: 'mouse' }, { on: ['finger'], text: 'finger' }], 80);
        sheet(s, -60, 180, 'Intent', [{ text: 'x', right: lit('walk', 'fire') ? '-1' : '0', lit: lit('walk', 'fire') }, { text: 'y', right: '0' }, { text: 'rune', right: lit('fire', 'cast') ? 'fire' : 'none', lit: lit('fire', 'cast') }, { text: 'cast', right: lit('cast', 'rules') ? 'yes' : 'no', lit: lit('cast', 'rules') }], while_(s, ['note']), 260);
      },
    }),
    scene({
      say: 'On a phone, the left half of the screen is the stick, and every button does the same job as its key.',
      cuts: [{
        setup: TOWN, hud: 1, speed: 0,
        ready: s => { const { h } = s.hook.screen(); s.hook.holdFinger({ x: h * 0.3, y: h * 0.72 }, { x: h * 0.42, y: h * 0.66 }); },
        each: s => { s.hook.live(2); },
      }],
    }),
    scene({
      say: 'Step onto a way out, and a circle closes on the mage. The world holds its breath, then opens on the next place.',
      cuts: [{ setup: 'area town; teach; clock 15:00; tp 24 23.6; face s; wait 2', keys: n => (n < 250 ? { y: 1 } : {}), hud: 1 }],
    }),
    scene({
      say: 'Story moments are cutscenes. The camera moves in, the words wait for you, and then the game carries on from the same step.',
      tail: 1.6,
      cuts: [
        { setup: '', ready: s => { s.hook.newGame(1); }, shown: true, each: s => { if (s.t > s.at('then') && s.frame % 12 === 0) s.hook.ui({ confirm: true }); } },
      ],
    }),
  ],
};
