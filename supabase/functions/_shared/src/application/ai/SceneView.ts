// Generated from src/application/ai/SceneView.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import type { ClueSense, PlacedProp, ZoneKind } from '../../domain/board/GridMap.ts';
import type { RollMessage } from '../dice/RollMessage.ts';

/** A zone that the party found, as the context tells it: where, what, the words of its clue and the characters that found it. */
export type FoundView = {
  id: string;
  kind: ZoneKind;
  cells: readonly number[];
  clue?: { text: string; sense: ClueSense };
  /** The names of the characters that met its difficulty; none for a trap that went off in front of everybody. */
  by: readonly string[];
};

/** The map as far as the context needs it. It carries no GridMap, so no secret of the map can reach the model. */
export type SceneView = {
  location: string;
  /** The map of the game master's library the board was made from, when it was made from one. */
  mapId?: string | null;
  mapWidth: number;
  mapHeight: number;
  cellFeet: number;
  /** All the tokens of the board; only those players are shown are written. */
  tokens: readonly BoardToken[];
  /** The people of the story the party does not see now, for the game master alone: none when the reader may not be told. */
  away?: readonly BoardToken[];
  /** The props of the map the party has seen or remembers, with nothing else of the map; none when the scene has none. */
  props?: readonly PlacedProp[];
  /** What the characters found of the secrets and traps of the map, and nothing of what they did not find; none when the reader may not be told. */
  found?: readonly FoundView[];
  /** What the spells that are kept up do by themselves as a turn begins or ends, by the token of who keeps up each. */
  kept?: readonly { casterId: string; name: string; when: 'start' | 'end' }[];
  /** The day of the game the table is on; none when it is not read. */
  day?: number;
  /** The names of the characters of the short rest that is open, who may spend hit dice; none when there is no such rest. */
  shortRest?: readonly string[];
  /** The ground around the party and the creatures in sight, already written; empty when there is none to tell of. */
  ground?: string;
  /** The rooms the party has seen, already written; none when the reader may not be told their names. */
  rooms?: string;
  /** The doors the party knows of, already written; empty when there is none. */
  doors?: string;
  /** Recent rolls; only the public ones that are open are written. */
  rolls: readonly RollMessage[];
  /** The name of the one character each person plays, by the id of the person, for the rolls they make with no token. */
  rollers: ReadonlyMap<string, string>;
};
