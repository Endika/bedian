import type { BoardToken } from '../../../domain/board/BoardToken';
import type { SizeCategory, TokenSide } from '../../../domain/board/GridMap';
import type { HitPoints } from '../../../domain/board/hitPoints';
import type { TokenBars } from '../../../domain/board/tokenBars';
import type { BoardResult } from './results';

/** The server gives the id and makes the size from the category. */
export type CustomTokenSpec = {
  label: string;
  side: TokenSide;
  category: SizeCategory;
  /** Only for a token of the ambient side. */
  ambientScript?: string | null;
  /** Bestiary slug. */
  monsterId?: string | null;
  /** Default: the face of what it is made from. */
  portrait?: string | null;
  x: number;
  y: number;
  speedFeet: number;
  hidden: boolean;
  /** Never for a token of the party. */
  noticeDc?: number | null;
  /** Only for a token of the party. */
  ownerId?: string | null;
};

/** The server reads name, size, speed and senses from the sheet. */
export type CastTokenSpec = { characterId: string; x: number; y: number };

export type TokenSpec = CustomTokenSpec | CastTokenSpec;

export const isCastSpec = (spec: TokenSpec): spec is CastTokenSpec => 'characterId' in spec;

export type PlaceTokenRequest = {
  boardId: string;
  version: number;
  token: TokenSpec;
};

export type PlaceTokenAnswer = { version: number; tokenId: string; tokens: BoardToken[] };

/** All or none. */
export type PlaceManyRequest = {
  boardId: string;
  version: number;
  tokens: readonly TokenSpec[];
  /** Tokens a cut removes afterwards: they do not count as in the way. */
  ignoring?: readonly string[];
};

export type PlaceManyAnswer = { version: number; tokenIds: string[]; tokens: BoardToken[] };

export type RemoveTokenRequest = { boardId: string; tokenId: string; version: number };

/** What is left out stays; one must be given. A token of the party is never hidden. */
export type PatchTokenRequest = RemoveTokenRequest & {
  hidden?: boolean;
  side?: TokenSide;
  label?: string;
  /** Null takes it from whoever has it. */
  ownerId?: string | null;
  /** Null removes them; for a character only `current` may differ from its sheet. */
  hp?: HitPoints | null;
  conditions?: readonly string[];
  exhaustion?: number;
};

export type SetBarsRequest = RemoveTokenRequest & { bars: TokenBars };

/** Lowercase `#rrggbb`; null is the side's colour. */
export type SetBorderRequest = RemoveTokenRequest & { color: string | null };

export type SetNoticeDcRequest = RemoveTokenRequest & { dc: number | 'stealth' | null };

/** Each on the nearest free cell. */
export type CopyRequest = RemoveTokenRequest & { count: number };

export type CopyAnswer = { version: number; tokenIds: string[]; tokens: BoardToken[] };

/** What the group sees instead. */
export type DisguiseRequest = RemoveTokenRequest & {
  label: string;
  side: 'foe' | 'neutral';
  /** Null is the first letter of the name. */
  portrait: string | null;
};

/** Original or copy; without `tokenId`, every copy of the board. */
export type RemoveCopiesRequest = { boardId: string; version: number; tokenId?: string };

export type TokensAnswer = { version: number; tokens: BoardToken[] };

export type BoardTokens = {
  /** Game master only. */
  place(request: PlaceTokenRequest): Promise<BoardResult<PlaceTokenAnswer>>;
  /** Game master only; all or none. */
  placeMany(request: PlaceManyRequest): Promise<BoardResult<PlaceManyAnswer>>;
  remove(request: RemoveTokenRequest): Promise<BoardResult<TokensAnswer>>;
  /** Game master only. A token that leaves the party loses its owner. */
  patch(request: PatchTokenRequest): Promise<BoardResult<TokensAnswer>>;
  /** Game master or whoever carries the token; others are told only the bars shown to the table. */
  setBars(request: SetBarsRequest): Promise<BoardResult<TokensAnswer>>;
  /** Game master or whoever carries the token. */
  setBorder(request: SetBorderRequest): Promise<BoardResult<TokensAnswer>>;
  /** Game master only. The answer holds no word of what was noticed. */
  setNoticeDc(request: SetNoticeDcRequest): Promise<BoardResult<TokensAnswer>>;
  /** Game master only, who alone is told which is the real one. */
  copy(request: CopyRequest): Promise<BoardResult<CopyAnswer>>;
  /** Game master only. The truth stays with the server and the game master. */
  disguise(request: DisguiseRequest): Promise<BoardResult<TokensAnswer>>;
  reveal(request: RemoveTokenRequest): Promise<BoardResult<TokensAnswer>>;
  removeCopies(request: RemoveCopiesRequest): Promise<BoardResult<TokensAnswer>>;
};
