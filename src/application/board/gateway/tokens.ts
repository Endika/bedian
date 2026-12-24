import type { BoardToken } from '../../../domain/board/BoardToken';
import type { SizeCategory, TokenSide } from '../../../domain/board/GridMap';
import type { HitPoints } from '../../../domain/board/hitPoints';
import type { TokenBars } from '../../../domain/board/tokenBars';
import type { BoardResult } from './results';

/** A token the game master makes up: the server gives it its id and makes its size from its category. */
export type CustomTokenSpec = {
  label: string;
  side: TokenSide;
  category: SizeCategory;
  /** The slug of an ambient script, only for a token of the ambient side; none when left out. */
  ambientScript?: string | null;
  /** The slug of the bestiary creature it is made from; none when left out. */
  monsterId?: string | null;
  /** The portrait of a person to wear; the face of what it is made from when left out. */
  portrait?: string | null;
  /** The top left cell of the square it covers. */
  x: number;
  y: number;
  speedFeet: number;
  hidden: boolean;
  /** How hard it is for the party to notice it while it hides, never for a token of the party; none when left out. */
  noticeDc?: number | null;
  /** A player of the campaign who moves it, only for a token of the party; none when left out. */
  ownerId?: string | null;
};

/** A token made from a character cast at the table: the server reads its name, size, speed and senses from the sheet, and the person in the seat moves it. */
export type CastTokenSpec = { characterId: string; x: number; y: number };

export type TokenSpec = CustomTokenSpec | CastTokenSpec;

export const isCastSpec = (spec: TokenSpec): spec is CastTokenSpec => 'characterId' in spec;

/** What the game master asks to put on a board. */
export type PlaceTokenRequest = {
  boardId: string;
  /** The version of the board the screen is showing. */
  version: number;
  token: TokenSpec;
};

/** The new version, the id the server gave the token and every token of the board. */
export type PlaceTokenAnswer = { version: number; tokenId: string; tokens: BoardToken[] };

/** Tokens to put on one board together, each as `PlaceTokenRequest` has it: all of them go on or none. */
export type PlaceManyRequest = {
  boardId: string;
  version: number;
  tokens: readonly TokenSpec[];
  /** Tokens of this board that a cut takes away once these are placed: they do not count as in the way. */
  ignoring?: readonly string[];
};

/** The new version, the ids the server gave the tokens (in the order asked) and every token of the board. */
export type PlaceManyAnswer = { version: number; tokenIds: string[]; tokens: BoardToken[] };

export type RemoveTokenRequest = { boardId: string; tokenId: string; version: number };

/** What the game master changes of a token: what is left out stays as it is, and one must be given. A token of the party is never hidden. */
export type PatchTokenRequest = RemoveTokenRequest & {
  hidden?: boolean;
  side?: TokenSide;
  label?: string;
  /** A player of the campaign to give a token of the party to, or null to take it from whoever has it. */
  ownerId?: string | null;
  /** The hit points to give the token, or null to take them away; for a character only `current` may differ from its sheet. */
  hp?: HitPoints | null;
  /** The ids of the conditions the token has from now on, which replace the ones it had. */
  conditions?: readonly string[];
  /** The level of exhaustion the token has from now on, 0 to 6. */
  exhaustion?: number;
};

/** The bars to give a token, the three places of them; a place with null has none. */
export type SetBarsRequest = RemoveTokenRequest & { bars: TokenBars };

/** The border colour to give a token as lowercase `#rrggbb`, or null for the colour of its side. */
export type SetBorderRequest = RemoveTokenRequest & { color: string | null };

/** How hard it is to notice a token that hides: a difficulty, null for none, or `'stealth'` for the one its Stealth makes. */
export type SetNoticeDcRequest = RemoveTokenRequest & { dc: number | 'stealth' | null };

/** Copies of a token to make: the server puts each on the free cell nearest to it. */
export type CopyRequest = RemoveTokenRequest & { count: number };

/** The new version, the ids the server gave the copies and every token of the board. */
export type CopyAnswer = { version: number; tokenIds: string[]; tokens: BoardToken[] };

/** The name and the side the group is to see of a token that is something else. */
export type DisguiseRequest = RemoveTokenRequest & {
  label: string;
  side: 'foe' | 'neutral';
  /** The stock portrait the group sees, or null for the first letter of the name. */
  portrait: string | null;
};

/** The copies of a token to take away, whether it is the original or one of them; with no token, every copy of the board. */
export type RemoveCopiesRequest = { boardId: string; version: number; tokenId?: string };

/** The new version, or the same when nothing changed, and every token of the board. */
export type TokensAnswer = { version: number; tokens: BoardToken[] };

/** The tokens on a board and how each of them looks. */
export type BoardTokens = {
  /** Only for the game master. The token must lie on the map and on no other token; the party sees at once what it sees from there. */
  place(request: PlaceTokenRequest): Promise<BoardResult<PlaceTokenAnswer>>;
  /** Only for the game master. As `place` for several tokens, all or none, with the party's sight worked out once with every one there. */
  placeMany(request: PlaceManyRequest): Promise<BoardResult<PlaceManyAnswer>>;
  /** Only for the game master. The light the token carried goes with it. */
  remove(request: RemoveTokenRequest): Promise<BoardResult<TokensAnswer>>;
  /** Only for the game master. A token that leaves the party loses its owner. */
  patch(request: PatchTokenRequest): Promise<BoardResult<TokensAnswer>>;
  /** For the game master, or the person who carries the token. Replaces the bars it carries: the server tells the others only of those shown to the table. */
  setBars(request: SetBarsRequest): Promise<BoardResult<TokensAnswer>>;
  /** For the game master, or the person who carries the token. Gives it a border colour of its own, or null for the one of its side. */
  setBorder(request: SetBorderRequest): Promise<BoardResult<TokensAnswer>>;
  /** Only for the game master. Sets how hard it is for the party to notice a token that hides, or takes it away; the answer holds no word of what was noticed. */
  setNoticeDc(request: SetNoticeDcRequest): Promise<BoardResult<TokensAnswer>>;
  /** Only for the game master. Makes copies of a token that look exactly like it: only the game master is told which is the real one. */
  copy(request: CopyRequest): Promise<BoardResult<CopyAnswer>>;
  /** Only for the game master. Makes a token show the group another name and side; the truth stays with the server and the game master. */
  disguise(request: DisguiseRequest): Promise<BoardResult<TokensAnswer>>;
  /** Only for the game master. Uncovers a disguised token: the group is shown what it is. */
  reveal(request: RemoveTokenRequest): Promise<BoardResult<TokensAnswer>>;
  /** Only for the game master. Takes the copies of a token, or all the copies of the board, away at once. */
  removeCopies(request: RemoveCopiesRequest): Promise<BoardResult<TokensAnswer>>;
};
