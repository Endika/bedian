import type { EffectSettings } from './effectSettings';
import type { AreaPlan, AttackPlan, Plan, Point, Weapon } from './plan/Plan';
import type { CueId, SoundPlayer } from './SoundPlayer';
import type { Verdict } from './scenes';

/** `gain` already includes the volume; `at` in ms from now. */
export type Playable = { cue: CueId; gain: number; at: number };

/** The ear tells only two levels: whole and half. */
const ONE_END_LEVEL = 0.5;
/** Short scenes come with others, so each is quieter. */
const SHORT_LEVEL = 0.6;

const LAUNCH: Record<Weapon, CueId | null> = {
  arrow: 'bow',
  thrown: 'whistle',
  bolt: 'magic',
  slash: 'blade',
  thrust: 'blade',
  bash: null,
};

const IMPACT: Record<Verdict, CueId> = { hit: 'blow', crit: 'crit', miss: 'miss' };

const level = (settings: EffectSettings, seenBoth: boolean, short: boolean): number =>
  settings.volume * (seenBoth ? 1 : ONE_END_LEVEL) * (short ? SHORT_LEVEL : 1);

/** Needs the origin in view. With the target in view, only if drawn (not in calm or short). */
const launches = (
  plan: { origin: Point | null; calm: boolean },
  targetSeen: boolean,
  short: boolean,
) => plan.origin !== null && (!targetSeen || (!plan.calm && !short));

function attackSound(plan: AttackPlan, short: boolean, gain: number): Playable[] {
  const launch = LAUNCH[plan.weapon];
  const sounds: Playable[] = [];
  if (launch !== null && launches(plan, plan.target !== null, short)) {
    sounds.push({ cue: launch, gain, at: 0 });
  }
  // Null when the target is out of view: no sound.
  if (plan.verdict !== null) {
    sounds.push({ cue: IMPACT[plan.verdict], gain, at: plan.impactAt });
  }
  return sounds;
}

function areaSound(plan: AreaPlan, short: boolean, gain: number): Playable[] {
  const sounds: Playable[] = [
    { cue: plan.tint === 'fire' ? 'fire' : 'blow', gain, at: plan.impactAt },
  ];
  if (launches(plan, true, short)) sounds.push({ cue: 'magic', gain, at: 0 });
  return sounds;
}

/**
 * Only what the drawing shows, when it shows it; mono and distance free, so it tells nothing more.
 * Calm has no flight, so only the result sounds.
 */
export function soundOf(plan: Plan, short: boolean, settings: EffectSettings): Playable[] {
  if (settings.muted || settings.volume === 0) return [];
  switch (plan.kind) {
    case 'attack':
      return attackSound(
        plan,
        short,
        level(settings, plan.origin !== null && plan.target !== null, short),
      );
    case 'area':
      return areaSound(plan, short, level(settings, plan.origin !== null, short));
    default:
      return [{ cue: plan.kind, gain: level(settings, true, short), at: plan.impactAt }];
  }
}

/** Only a natural 20 or 1 on a d20. */
export function dieSound(sides: number, face: number, settings: EffectSettings): Playable[] {
  if (settings.muted || settings.volume === 0 || sides !== 20) return [];
  if (face === 20) return [{ cue: 'crit', gain: settings.volume, at: 0 }];
  return face === 1 ? [{ cue: 'fumble', gain: settings.volume, at: 0 }] : [];
}

export function playAll(player: SoundPlayer, sounds: readonly Playable[]): void {
  for (const { cue, gain, at } of sounds) player.play(cue, gain, at);
}
