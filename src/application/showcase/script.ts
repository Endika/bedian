import type { Cell } from '../../domain/board/edges';
import { emptyFog, type FogMemory, fogCellState, mergeFog } from '../../domain/board/fog/FogMemory';
import type { GridMap } from '../../domain/board/GridMap';
import { computeVisibility } from '../../domain/board/visibility/computeVisibility';
import { srdVision } from '../../domain/mechanics/srd/srdVision';
import type { FoundMark } from '../board/secrets/foundMarks';
import { type FogShade, fogShadeOf } from '../board/table/fogShade';
import type { CombatContent } from '../gamelog/combatEvents';
import { type Doorway, withDoor } from './stage';

export type ShowcaseLine =
  | { kind: 'master'; text: string }
  | {
      kind: 'voice';
      by: string;
      text: string;
      /** What it made of something hidden without a roll, shown on the board. */
      tag?: string;
    }
  | {
      kind: 'check';
      by: string;
      text: string;
      natural: number;
      verdict: string;
      /** Shown once the die lands; a critical says so by itself. */
      tag?: string;
    };

/** Happens in the order of its fields. */
export type Beat = {
  open?: Doorway;
  /** Seen by the group from now on, when in sight. */
  reveal?: readonly string[];
  walk?: { who: string; path: readonly Cell[] };
  /** Marked on the board from now on. */
  found?: FoundMark;
  line: ShowcaseLine;
  /** Written in the record with the line. */
  fight?: readonly CombatContent[];
  falls?: string;
};

export type Scene = {
  id: string;
  name: string;
  /** Every token where it starts. */
  map: GridMap;
  beats: readonly Beat[];
};

export type ShowcaseFrame = {
  /** Only the tokens the group sees. */
  map: GridMap;
  fog: FogShade;
  marks: readonly FoundMark[];
  voice: Extract<ShowcaseLine, { kind: 'voice' }> | null;
  /** Lands on the scripted face. */
  roll: Extract<ShowcaseLine, { kind: 'check' }> | null;
  fight: readonly CombatContent[];
  /** In ms; for a roll, from when the die lands. */
  ms: number;
};

export const STEP_MS = 300;
export const FIGHT_MS = 2800;
/** After what only the game master tells. */
export const PAUSE_MS = 1200;
export const LANDED_MS = 2300;
const READ_MS = 1500;
const MS_PER_CHAR = 45;

export const readingMs = (text: string): number => READ_MS + MS_PER_CHAR * text.length;

type State = { map: GridMap; memory: FogMemory; marks: readonly FoundMark[] };

const change = (map: GridMap, id: string, to: Partial<GridMap['tokens'][number]>): GridMap => ({
  ...map,
  tokens: map.tokens.map((token) => (token.id === id ? { ...token, ...to } : token)),
});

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

/** Deterministic. Walls, doors, light and fog are the table's. */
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

/** The last moment with somebody talking. */
export const stillOf = (frames: readonly ShowcaseFrame[]): number =>
  frames.map(({ voice }) => voice !== null).lastIndexOf(true);
