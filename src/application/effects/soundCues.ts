import type { Plan, Weapon } from './effectPlan';
import type { EffectSettings } from './effectSettings';
import type { CueId, SoundPlayer } from './SoundPlayer';
import type { Verdict } from './scenes';

/** A sound to play: which, how loud (already with the volume of the person) and when, in milliseconds from now. */
export type Playable = { cue: CueId; gain: number; at: number };

/** Half as loud when one end of the blow is not in view: the only two levels the ear can tell are whole and half. */
const ONE_END_LEVEL = 0.5;
/** A scene told in short comes with others, so each one sounds lower. */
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

/**
 * The sounds of a scene: only what the drawing shows, at the moment it shows it. The sound is mono and
 * does not change with the distance, so it tells nothing more: whole when both ends are in view, half
 * when only one is. The drawing of the calm version has no flight, so there only the result sounds.
 */
export function soundOf(plan: Plan, short: boolean, settings: EffectSettings): Playable[] {
  if (settings.muted || settings.volume === 0) return [];
  const seenBoth = plan.origin !== null && plan.target !== null;
  const gain = settings.volume * (seenBoth ? 1 : ONE_END_LEVEL) * (short ? SHORT_LEVEL : 1);
  const launch = LAUNCH[plan.weapon];
  const sounds: Playable[] = [];
  if (launch !== null && plan.origin !== null && (!seenBoth || (!plan.calm && !short))) {
    sounds.push({ cue: launch, gain, at: 0 });
  }
  // The verdict is null when the target is not in view, so a blow that is not seen lands with no sound.
  if (plan.verdict !== null) {
    sounds.push({ cue: IMPACT[plan.verdict], gain, at: plan.impactAt });
  }
  return sounds;
}

/** The sound of a die that has settled: only the natural 20 and the natural 1 of a d20 have one. */
export function dieSound(sides: number, face: number, settings: EffectSettings): Playable[] {
  if (settings.muted || settings.volume === 0 || sides !== 20) return [];
  if (face === 20) return [{ cue: 'crit', gain: settings.volume, at: 0 }];
  return face === 1 ? [{ cue: 'fumble', gain: settings.volume, at: 0 }] : [];
}

export function playAll(player: SoundPlayer, sounds: readonly Playable[]): void {
  for (const { cue, gain, at } of sounds) player.play(cue, gain, at);
}
