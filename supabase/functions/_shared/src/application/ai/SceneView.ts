// Generated from src/application/ai/SceneView.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import type { ClueSense, PlacedProp, ZoneKind } from '../../domain/board/GridMap.ts';
import type { RollMessage } from '../dice/RollMessage.ts';

export type FoundView = {
  id: string;
  kind: ZoneKind;
  cells: readonly number[];
  clue?: { text: string; sense: ClueSense };
  /** Empty for a trap that went off in front of everybody. */
  by: readonly string[];
};

/** Carries no GridMap, so no map secret can reach the model. */
export type SceneView = {
  location: string;
  mapId?: string | null;
  mapWidth: number;
  mapHeight: number;
  cellFeet: number;
  /** Only those players are shown are written. */
  tokens: readonly BoardToken[];
  /** Story people out of the party's sight, for the game master only. */
  away?: readonly BoardToken[];
  /** Only seen or remembered props. */
  props?: readonly PlacedProp[];
  /** Only what was found, and none when the reader may not be told. */
  found?: readonly FoundView[];
  /** By the token of who keeps up each. */
  kept?: readonly {
    casterId: string;
    name: string;
    when: 'start' | 'end' | 'hit';
    /** When it is put on some and not on a place. */
    targetIds?: readonly string[];
  }[];
  day?: number;
  /** Who may spend hit dice; none with no open short rest. */
  shortRest?: readonly string[];
  /** Already written; empty when there is none. */
  ground?: string;
  chasms?: string;
  /** None when the reader may not be told their names. */
  rooms?: string;
  /** Already written; empty when there is none. */
  doors?: string;
  /** Only the public, open ones are written. */
  rolls: readonly RollMessage[];
  /** By person id, for rolls made with no token. */
  rollers: ReadonlyMap<string, string>;
};
