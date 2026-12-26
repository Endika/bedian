import type { Clue, ZoneKind } from '../../../domain/board/GridMap';
import type { ViewRequest } from './play';
import type { BoardResult } from './results';

export type SecretsRequest = ViewRequest;

/** Never how far the clue reaches. */
export type FoundClue = Pick<Clue, 'text' | 'sense'>;

/** Cell indices are `y * width + x`; nothing more than this is told. */
export type FoundZone = {
  id: string;
  kind: ZoneKind;
  cells: readonly number[];
  clue?: FoundClue;
};

export type ZoneMark = { tokenId: string; score: number; dc: number; found: boolean };

export type SecretZone = {
  id: string;
  kind: ZoneKind;
  name: string;
  dc: number | null;
  skillId: string | null;
  cells: readonly number[];
  marks: readonly ZoneMark[];
  clue?: Clue;
  /** `pending`: its effect is still to be written. */
  trap?: TrapStatus;
  stepped?: readonly string[];
};

export type TrapStatus = { armed: boolean; timesSprung: number; pending: boolean };

export type SecretAction = 'rearm' | 'disarm' | 'found' | 'finish';

export type SecretActRequest = { boardId: string; zoneId: string; action: SecretAction };

export type HidingCreature = {
  tokenId: string;
  name: string;
  dc: number;
  cells: readonly number[];
  marks: readonly ZoneMark[];
};

/** The id is made up for the answer. */
export type Stir = { id: string; cells: readonly number[] };

/**
 * Go by `view`, not `viewer`: `'gm'` is the whole picture, `'found'` only what the viewer's tokens
 * found.
 */
export type SecretsAnswer =
  | {
      version: number;
      viewer: string;
      view: 'gm';
      zones: readonly SecretZone[];
      hiding?: readonly HidingCreature[];
    }
  | {
      version: number;
      viewer: string;
      view: 'found';
      zones: readonly FoundZone[];
      stirs?: readonly Stir[];
    };

export type BoardSecrets = {
  secrets(request: SecretsRequest): Promise<BoardResult<SecretsAnswer>>;
  /** Game master only. Changes nothing a player reads until it is found. */
  secretAct(request: SecretActRequest): Promise<BoardResult<Record<string, never>>>;
};
