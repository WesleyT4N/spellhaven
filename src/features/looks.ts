// How every feature looks and sounds (see kinds.ts), for the scenes: sound.ts, worldFx.ts, worldRecipes.ts, hitFeelView.ts,
// toasts.ts, propFx.ts, daySummary.ts and worldStage.ts. A new feature adds itself to LOOKS, and its effects to FEATURE_BURSTS
// or FEATURE_STEADY.
import type { World } from '../game/world';
import type { ParticleFx } from '../scenes/particleFx';
import type { PropEffect } from '../scenes/propFx';
import type { AmbienceName, MusicName, SoundName } from '../scenes/sound';
import type { FeatureEvent } from './events';
import { DESCENT_BURSTS, DESCENT_STEADY, descentLook } from './descent/look/look';
import { GROWING_BURSTS, GROWING_STEADY, growingLook } from './growing/look/look';
import type { Blow, Bursts, DayGrowth, FeatureLook } from './kinds';
import { MINE_BURSTS, mineLook } from './mine/look';
import { PRIMER_BURSTS, primerLook } from './primer/look/look';
import { QUEEN_BURSTS, QUEEN_STEADY, queenLook } from './queen/look/look';
import { RAISING_BURSTS, RAISING_STEADY, raisingLook } from './raising/look/look';
import { SIEGE_BURSTS, siegeLook } from './siege/look/look';
import { SUPPER_BURSTS, supperLook } from './supper/look/look';
import { TIMBER_BURSTS, timberLook } from './timber/look/look';
import { TRAIL_BURSTS, TRAIL_STEADY, trailLook } from './trail/look/look';

/** A look asked about any feature's event: it answers for its own and has nothing to say about the rest. */
const look = <E extends FeatureEvent>(l: FeatureLook<E>) => ({
  strikes: l.strikes ?? {}, music: l.music ?? {}, ambience: l.ambience ?? {}, dark: l.dark ?? [], props: l.props ?? {},
  sounds: (e: FeatureEvent): readonly SoundName[] => (l.owns(e) ? l.sounds(e) : []),
  effects: (e: FeatureEvent, parts: Pick<ParticleFx, 'burst'>): void => { if (l.owns(e)) l.effects(e, parts); },
  blow: (e: FeatureEvent): Blow | null => (l.owns(e) ? l.blow(e) : null),
  toast: (e: FeatureEvent): string | null => (l.owns(e) ? l.toast?.(e) ?? null : null),
  track: (world: World): MusicName | 'quiet' | null => l.track?.(world) ?? null,
  morning: (world: World): string | null => l.morning?.(world) ?? null,
  grew: (world: World): DayGrowth | null => l.grew?.(world) ?? null,
});

const LOOKS = [look(timberLook), look(mineLook), look(trailLook), look(growingLook), look(raisingLook), look(queenLook), look(descentLook), look(siegeLook), look(supperLook), look(primerLook)];

/** The features' effects, by name: the ones that play once, and the ones that go on while they are held. */
export const FEATURE_BURSTS = { ...TIMBER_BURSTS, ...MINE_BURSTS, ...TRAIL_BURSTS, ...GROWING_BURSTS, ...RAISING_BURSTS, ...QUEEN_BURSTS, ...DESCENT_BURSTS, ...SIEGE_BURSTS, ...SUPPER_BURSTS, ...PRIMER_BURSTS } satisfies Bursts;
export const FEATURE_STEADY = { ...TRAIL_STEADY, ...GROWING_STEADY, ...RAISING_STEADY, ...QUEEN_STEADY, ...DESCENT_STEADY } satisfies Bursts;
export const FEATURE_STRIKES: Readonly<Record<string, SoundName>> = Object.fromEntries(LOOKS.flatMap(l => Object.entries(l.strikes)));
export const FEATURE_MUSIC: Readonly<Record<string, MusicName>> = Object.fromEntries(LOOKS.flatMap(l => Object.entries(l.music)));
export const FEATURE_AMBIENCE: Readonly<Record<string, AmbienceName>> = Object.fromEntries(LOOKS.flatMap(l => Object.entries(l.ambience)));
/** What a feature has to say about the music now: a track, 'quiet', or null for nothing. */
export function featureTrack(world: World): MusicName | 'quiet' | null {
  for (const l of LOOKS) { const t = l.track(world); if (t) return t; }
  return null;
}
/** What the page between two days says of what is coming, where a feature has something: null for nothing. */
export function featureMorning(world: World): string | null {
  for (const l of LOOKS) { const t = l.morning(world); if (t) return t; }
  return null;
}
/** What of a feature's grew over the day that ended, for the same page: null for nothing. */
export function featureGrowth(world: World): DayGrowth | null {
  for (const l of LOOKS) { const g = l.grew(world); if (g) return g; }
  return null;
}
export const FEATURE_PROPS: Readonly<Record<string, readonly PropEffect[]>> = Object.fromEntries(LOOKS.flatMap(l => Object.entries(l.props)));

const DARK = new Set(LOOKS.flatMap(l => l.dark));
/** Is this area lit as the dead of night whatever the hour? */
export const isDark = (area: string): boolean => DARK.has(area);

export const featureSounds = (e: FeatureEvent): SoundName[] => LOOKS.flatMap(l => l.sounds(e));
export const featureEffects = (e: FeatureEvent, parts: Pick<ParticleFx, 'burst'>): void => { for (const l of LOOKS) l.effects(e, parts); };
export function featureBlow(e: FeatureEvent): Blow | null {
  for (const l of LOOKS) { const b = l.blow(e); if (b) return b; }
  return null;
}
export function featureToast(e: FeatureEvent): string | null {
  for (const l of LOOKS) { const t = l.toast(e); if (t) return t; }
  return null;
}
