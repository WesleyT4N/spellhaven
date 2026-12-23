// Every section that has a video.
import type { Section } from '../section';
import { assets } from './assets';
import { buildTesting } from './build-testing';
import { gameplay } from './gameplay';
import { lastMagesTrail } from './last-mages-trail';
import { loopWorldStep } from './loop-world-step';
import { mageSpells } from './mage-spells';
import { mageQueen } from './mage-queen';
import { monstersNight } from './monsters-night';
import { nightSheAttacks } from './night-she-attacks';
import { overview } from './overview';
import { scenesInput } from './scenes-input';
import { standIns } from './stand-ins';
import { storeAlchemy } from './store-alchemy';
import { storyWeek } from './story-week';
import { growingTown } from './growing-town';
import { raisingTower } from './raising-tower';
import { theMine } from './the-mine';
import { theScript } from './the-script';
import { townsMemory } from './towns-memory';
import { villagersRequests } from './villagers-requests';
import { weather } from './weather';
import { supper } from './supper';
import { wayDown } from './way-down';
import { worldTime } from './world-time';

export const SECTIONS: readonly Section[] = [overview, loopWorldStep, scenesInput, gameplay, worldTime, mageSpells, villagersRequests, storeAlchemy, monstersNight, storyWeek, theMine, lastMagesTrail, townsMemory, growingTown, weather, raisingTower, wayDown, mageQueen, nightSheAttacks, supper, assets, theScript, buildTesting, standIns];
