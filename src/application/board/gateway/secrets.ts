import type { Clue, ZoneKind } from '../../../domain/board/GridMap';
import type { ViewRequest } from './play';
import type { BoardResult } from './results';

/** What the table asks of what the map hides: as `viewAs` is asked, with the same `viewer`. */
export type SecretsRequest = ViewRequest;

/** What a clue tells the one who finds it: the words and the sense that caught them, never how far it reaches. */
export type FoundClue = Pick<Clue, 'text' | 'sense'>;

/**
 * A zone that the tokens of the viewer found: where it is (cell indices `y * width + x`), what it is and the words of
 * its clue if it has one, and nothing else.
 */
export type FoundZone = {
  id: string;
  kind: ZoneKind;
  cells: readonly number[];
  clue?: FoundClue;
};

/** What one token made of a zone: its score, the difficulty it faced, and whether it found it. */
export type ZoneMark = { tokenId: string; score: number; dc: number; found: boolean };

/** A zone that hides something, as only the game master reads it. */
export type SecretZone = {
  id: string;
  kind: ZoneKind;
  name: string;
  dc: number | null;
  skillId: string | null;
  cells: readonly number[];
  marks: readonly ZoneMark[];
  /** The whole of the clue, as the map has it. */
  clue?: Clue;
  /** What became of a trap: whether it is armed, how often it went off, and whether its effect is still to be written. */
  trap?: TrapStatus;
  /** For a zone that warns: the tokens that stepped on it. */
  stepped?: readonly string[];
};

export type TrapStatus = { armed: boolean; timesSprung: number; pending: boolean };

/** What the game master does to a zone: arm a trap again, put it out of use, mark it as found by the party, or finish an effect left to write. */
export type SecretAction = 'rearm' | 'disarm' | 'found' | 'finish';

export type SecretActRequest = { boardId: string; zoneId: string; action: SecretAction };

/** A creature that hides, as only the game master reads it: where it is, how hard it is to notice, and what each token made of it. */
export type HidingCreature = {
  tokenId: string;
  name: string;
  dc: number;
  cells: readonly number[];
  marks: readonly ZoneMark[];
};

/** Something that the tokens of the viewer noticed stir where a creature hides: where it is, and nothing else. The id is made up for the answer. */
export type Stir = { id: string; cells: readonly number[] };

/**
 * What the map hides to a viewer. `view` says which of the two it is, and it is what to go by: `'gm'` is the
 * whole picture, `'found'` only what the tokens of the viewer found, whoever the viewer is. `viewer` is what was asked for.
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

/** What the map hides, and what is done with it. */
export type BoardSecrets = {
  /** What the map hides to a viewer, asked as `viewAs` is. Changes nothing. */
  secrets(request: SecretsRequest): Promise<BoardResult<SecretsAnswer>>;
  /** Only for the game master. Acts on a zone that hides something; changes nothing a player reads until it is found. */
  secretAct(request: SecretActRequest): Promise<BoardResult<Record<string, never>>>;
};
