// The trail's dev tools: the snapshots a preview opens in. Both have been to the mine's fifth floor and know every shape.
import type { FeatureTools } from '../kinds';

export const trailTools: FeatureTools = {
  recipes: [
    { id: 'trail', topic: 'trail', label: 'The first old spell', from: 'day-5', script: 'teach; floor 5; area hill; clock 7:00; tp 16.2 15.2; face w; mana 99' },
    { id: 'trail-seal', topic: 'trail', label: 'The seal in the mine', from: 'day-5', script: 'teach; floor 5; mana 99' },
  ],
};
