import type { Cell } from '../../domain/board/edges';
import { emptyFog, type FogMemory, fogCellState, mergeFog } from '../../domain/board/fog/FogMemory';
import type { GridMap } from '../../domain/board/GridMap';
import { computeVisibility } from '../../domain/board/visibility/computeVisibility';
import { srdVision } from '../../domain/mechanics/srd/srdVision';
import type { FoundMark } from '../board/secrets/foundMarks';
import { type FogShade, fogShadeOf } from '../board/table/fogShade';
import type { CombatContent } from '../gamelog/combatEvents';
import { type Doorway, withDoor } from './stage';

/** What is said in an example, which a screen reader reads whole: the game master narrates, a token speaks, or a d20 is rolled. */
export type ShowcaseLine =
  | { kind: 'master'; text: string }
  | {
      kind: 'voice';
      by: string;
      text: string;
      /** What it made of something hidden without a roll, shown on the board while it talks. */
      tag?: string;
    }
  | {
      kind: 'check';
      /** The token that rolls. */
      by: string;
      text: string;
      natural: number;
      verdict: string;
      /** What the roll comes to, shown under the die once it lands; a critical says so by itself. */
      tag?: string;
    };

/** One thing that happens in an example, in the order of its fields. */
export type Beat = {
  open?: Doorway;
  /** Hidden tokens that the group sees from now on, wherever they stand in its sight. */
  reveal?: readonly string[];
  /** The token is seen on each of the cells. */
  walk?: { who: string; path: readonly Cell[] };
  /** What somebody notices once there, marked on the board from now on. */
  found?: FoundMark;
  line: ShowcaseLine;
  /** What the fight writes in the record along with the line, which the board draws. */
  fight?: readonly CombatContent[];
  /** The token that is gone once the beat is over. */
  falls?: string;
};

export type Scene = {
  id: string;
  name: string;
  /** The map with every token where it starts. */
  map: GridMap;
  beats: readonly Beat[];
};

/** A moment of an example, with all there is to draw. */
export type ShowcaseFrame = {
  /** Only with the tokens the group sees. */
  map: GridMap;
  fog: FogShade;
  marks: readonly FoundMark[];
  /** The words of a token, over it. */
  voice: Extract<ShowcaseLine, { kind: 'voice' }> | null;
  /** The d20 thrown over the board, which lands on the face the script says. */
  roll: Extract<ShowcaseLine, { kind: 'check' }> | null;
  fight: readonly CombatContent[];
  /** How long it lasts; a roll, from when the die lands. */
  ms: number;
};

export const STEP_MS = 300;
export const FIGHT_MS = 2800;
/** How long the board is left alone after what only the game master tells. */
export const PAUSE_MS = 1200;
/** How long a die that has landed is left before the next thing happens. */
export const LANDED_MS = 2300;
const READ_MS = 1500;
const MS_PER_CHAR = 45;

/** How long a line is left before the next thing happens. */
export const readingMs = (text: string): number => READ_MS + MS_PER_CHAR * text.length;

type State = { map: GridMap; memory: FogMemory; marks: readonly FoundMark[] };

const change = (map: GridMap, id: string, to: Partial<GridMap['tokens'][number]>): GridMap => ({
  ...map,
  tokens: map.tokens.map((token) => (token.id === id ? { ...token, ...to } : token)),
});

/** The state once the group has looked round from where it stands, and what it sees. */
function look(state: State): { state: State; map: GridMap; fog: FogShade } {
  const { map } = state;
  const viewers = map.tokens
    .filter(({ side }) => side === 'party')
    .map(({ id }) => ({ tokenId: id }));
  const sight = computeVisibility(map, viewers, map.lights, srdVision);
  const memory = mergeFog(state.memory, sight);
  const cells = Array.from({ length: map.width * map.height }, (_, index) =>
    fogCellState(memory, sight, index),
  );
  return {
    state: { ...state, memory },
    map: {
      ...map,
      tokens: map.tokens.filter(({ id, hidden }) => !hidden && sight.visibleTokens.has(id)),
    },
    fog: fogShadeOf(cells, map.width, map.height),
  };
}

const lengthOf = ({ line, fight }: Beat): number =>
  Math.max(
    line.kind === 'voice' ? readingMs(line.text + (line.tag ?? '')) : PAUSE_MS,
    fight ? FIGHT_MS : 0,
  );

/**
 * The moments of an example, one after another: the same script always gives the same ones. The walls, the
 * doors, the light and the fog are those of the table, so that what is shown is what a game looks like.
 */
export function framesOf({ map, beats }: Scene): readonly ShowcaseFrame[] {
  const frames: ShowcaseFrame[] = [];
  let state: State = { map, memory: emptyFog(map.width, map.height), marks: [] };
  const show = (
    ms: number,
    { voice = null, roll = null, fight = [] }: Partial<ShowcaseFrame> = {},
  ) => {
    const seen = look(state);
    state = seen.state;
    frames.push({ map: seen.map, fog: seen.fog, marks: state.marks, voice, roll, fight, ms });
  };
  for (const beat of beats) {
    if (beat.open) state = { ...state, map: withDoor(state.map, beat.open, 'open') };
    beat.reveal?.forEach((id) => {
      state = { ...state, map: change(state.map, id, { hidden: false }) };
    });
    if (beat.walk) {
      const { who, path } = beat.walk;
      for (const cell of path) {
        state = { ...state, map: change(state.map, who, cell) };
        show(STEP_MS);
      }
    }
    if (beat.found) state = { ...state, marks: [...state.marks, beat.found] };
    const { line, fight = [] } = beat;
    if (line.kind === 'check') show(LANDED_MS, { roll: line });
    if (line.kind !== 'check' || fight.length > 0) {
      show(lengthOf(beat), { voice: line.kind === 'voice' ? line : null, fight });
    }
    const tokens = state.map.tokens.filter(({ id }) => id !== beat.falls);
    state = { ...state, map: { ...state.map, tokens } };
  }
  return frames;
}

/** The moment that says the most of an example that does not move: the last one with somebody talking. */
export const stillOf = (frames: readonly ShowcaseFrame[]): number =>
  frames.map(({ voice }) => voice !== null).lastIndexOf(true);
