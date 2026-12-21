import { CUES, type CueId } from './SoundPlayer';

/** The recorded takes of each sound, by number: `public/sounds/<cue>-<take>.mp3`. One is chosen at random each time. */
export const TAKES: Record<CueId, readonly number[]> = {
  bow: [2],
  whistle: [3, 4],
  magic: [3, 4],
  blade: [1, 4],
  blow: [1, 2, 3, 4],
  miss: [1, 3],
  crit: [1, 4],
  fumble: [1, 2],
  fire: [1, 3, 4],
  shield: [1, 4],
  heal: [2, 3],
  fall: [3, 4],
};

export const soundFile = (cue: CueId, take: number): string => `${cue}-${take}.mp3`;

/** Every file of every sound. */
export const SOUND_FILES: readonly string[] = CUES.flatMap((cue) =>
  TAKES[cue].map((take) => soundFile(cue, take)),
);
