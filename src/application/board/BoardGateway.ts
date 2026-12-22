import type { BoardToken } from '../../domain/board/BoardToken';
import type { DoorAction } from '../../domain/board/doors';
import type { EdgeChange } from '../../domain/board/edgeChanges';
import type { Cell, EdgeAddress } from '../../domain/board/edges';
import type { FogMemory } from '../../domain/board/fog/FogMemory';
import type {
  Clue,
  DoorState,
  GridMap,
  SizeCategory,
  TokenSide,
  ZoneKind,
} from '../../domain/board/GridMap';
import type { HitPoints } from '../../domain/board/hitPoints';
import type { MoveReason } from '../../domain/board/MoveError';
import type { TokenBars } from '../../domain/board/tokenBars';

export type BoardError =
  | 'invalid_request'
  | 'board_not_found'
  | 'campaign_not_found'
  | 'map_not_found'
  | 'too_many_boards'
  | 'map_too_crowded'
  | 'board_full'
  | 'no_party'
  | 'nobody_to_gather'
  | 'no_room'
  | 'token_not_found'
  | 'not_your_token'
  | 'player_not_found'
  | 'owner_not_player'
  | 'no_room_for_copies'
  | 'token_linked'
  | 'character_not_cast'
  | 'character_on_board'
  | 'stale_version'
  | 'move_blocked'
  | 'not_your_turn'
  | 'turn_moved'
  | 'cannot_act'
  | 'nothing_left'
  | 'conflict'
  | 'rate_limited'
  | 'must_stand'
  | 'out_of_bounds'
  | 'cell_occupied'
  | 'cell_blocked'
  | 'too_far_from_door'
  | 'not_a_door'
  | 'door_locked'
  | 'forbidden'
  | 'not_a_secret_door'
  | 'in_combat'
  | 'zone_not_found'
  | 'not_found'
  | 'network'
  | 'unknown';

/** A refused move says which rule it broke and at which step of the path, so the screen can mark it. */
export type BoardFailure =
  | { ok: false; error: BoardError }
  | { ok: false; error: 'move_refused'; reason: MoveReason; step: number };

export type BoardResult<T> = { ok: true; value: T } | BoardFailure;

export type MoveRequest = {
  boardId: string;
  tokenId: string;
  /** The cells to walk, next to the token's own first; the server checks every one. */
  path: readonly Cell[];
  /** The version of the board the screen is showing. */
  version: number;
  /** The game master puts the token on the last cell of the path, whatever lies between; the server refuses anyone else. */
  free?: boolean;
};

/** The new version, what the move cost in feet, and the tokens the person may see. */
export type MoveAnswer = { version: number; cost: number; tokens: BoardToken[] };

/** A character looks on purpose for what the map hides; asking again with the same key repeats that search and nothing else. */
export type SearchRequest = { boardId: string; tokenId: string; requestKey: string };

/** The new version of the board, the roll as the record has it, and whether the character found something it had not: nothing says what, or how hard it was. */
export type SearchAnswer = {
  version: number;
  total: number;
  natural: number;
  found: boolean;
  replayed?: boolean;
};

export type DoorRequest = { boardId: string; edge: EdgeAddress; action: DoorAction };

export type DoorAnswer = { version: number; edge: EdgeAddress; state: DoorState };

/** The game master changes edges of the board: all of them, judged against the version the screen is showing, or none. */
export type EdgesRequest = { boardId: string; version: number; changes: readonly EdgeChange[] };

/** The new version, or the same when every edge was already as asked, and how many edges were not. */
export type EdgesAnswer = { version: number; changed: number };

/** The game master's brush: `cover` takes cells back to unexplored for the party, `reveal` makes them explored. */
export type FogMode = 'cover' | 'reveal';

export type FogRequest = {
  boardId: string;
  /** The version of the board the screen is showing. */
  version: number;
  cells: readonly Cell[];
  mode: FogMode;
};

export type FogAnswer = { version: number };

/** The route a patrol walks, asked by the game master for a token of the board. */
export type RouteRequest = { boardId: string; tokenId: string };

/** Sets the route of a patrol from one to twenty cells in the order it walks them, or takes it away with null. */
export type SetRouteRequest = RouteRequest & { route: readonly Cell[] | null };

/** The route of a patrol, none (an empty list) when it has not one. */
export type RouteAnswer = { route: Cell[] };

/** The game master sets the townsfolk walking, judged against the version the screen is showing. */
export type AmbientRequest = { boardId: string; version: number };

/** The new version of the board, which moves by one whether somebody walked or not. */
export type AmbientAnswer = { version: number };

/** A token the game master makes up: the server gives it its id and makes its size from its category. */
export type CustomTokenSpec = {
  label: string;
  side: TokenSide;
  category: SizeCategory;
  /** The slug of an ambient script, only for a token of the ambient side; none when left out. */
  ambientScript?: string | null;
  /** The slug of the bestiary creature it is made from; none when left out. */
  monsterId?: string | null;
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

/**
 * `viewer` is `'party'` for the view of the whole party, `'gm'` for the whole board as only the game
 * master may see it, or the id of one player of the campaign.
 */
export type ViewRequest = { boardId: string; viewer: 'party' | 'gm' | string };

/**
 * What the server sends that viewer of a board: the map as players hold it, what the party remembers
 * of it and the tokens a player is shown, with the version of the board they belong to.
 */
export type ViewAnswer = {
  version: number;
  viewer: string;
  map: GridMap;
  fog: FogMemory;
  tokens: BoardToken[];
  /** The ids of the tokens whose sight counts for the party: no copy is one, so the fog is the server's. */
  viewers: string[];
};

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

/** A board of the game master's own library of maps, made for a campaign: the map is copied, so the library keeps its own. */
export type CreateBoardRequest = { campaignId: string; mapId: string; name: string };

export type CreatedBoard = { boardId: string; version: number };

/** What the table lists of a board before opening it; `active` is the board the campaign plays on. */
export type BoardSummary = {
  id: string;
  name: string;
  version: number;
  createdAt: string;
  /** The map of the game master's library the board was copied from; null for a board that was not. */
  sourceMapId?: string | null;
  /** The stored file of the background of the board's map, or null when it has none. */
  backgroundAssetId?: string | null;
  active: boolean;
};

/** The board the campaign plays on is now this one. */
export type ActivatedBoard = { boardId: string };

/** The party was taken from `fromBoardId`: how many tokens went, and the new version of the board they went to. */
export type TransferredGroup = {
  fromBoardId: string;
  moved: number;
  /** How many other boards still hold some of the party; 0 when the function does not say. */
  elsewhere: number;
  version: number;
};

/** The characters of the table that were on no board are on this one now: how many, and the new version of the board. */
export type GatheredParty = { placed: number; version: number };

/** The board the table is on now, and whether the trip made it from the map (false when it was already there). */
export type WentToMap = { boardId: string; created: boolean };

/**
 * Moves happen on the server, never here: the screen shows the walk, sends it, and goes back to what
 * the server says if it refuses or if there is no connection. Nothing is applied beforehand.
 */
export type BoardGateway = {
  move(request: MoveRequest): Promise<BoardResult<MoveAnswer>>;
  door(request: DoorRequest): Promise<BoardResult<DoorAnswer>>;
  /** Only for the game master. Makes the edges walls, windows, doors, secret doors or nothing, for everyone at once; the fog and the light follow. A secret door stays a wall to the players. */
  edges(request: EdgesRequest): Promise<BoardResult<EdgesAnswer>>;
  /** Only for the game master. Covers or reveals cells of the fog the whole party shares; a cell a token sees now is seen whatever is covered. */
  fog(request: FogRequest): Promise<BoardResult<FogAnswer>>;
  /** Only for the game master. Sets the townsfolk walking once, by rule: the board moves one version and the table is shown where they stand. In a combat nobody moves. */
  ambient(request: AmbientRequest): Promise<BoardResult<AmbientAnswer>>;
  /** Only for the game master, and only for a token whose script patrols. Reads the route it walks: nobody else is ever told it. */
  route(request: RouteRequest): Promise<BoardResult<RouteAnswer>>;
  /** Only for the game master. Sets the route a patrol walks, or takes it away; it starts from its first point. Nothing a player is shown changes. */
  setRoute(request: SetRouteRequest): Promise<BoardResult<RouteAnswer>>;
  /** The game master asks as the party, as a player or as `'gm'`; a player only as the party. Anyone else is told the board is not there. Changes nothing. */
  viewAs(request: ViewRequest): Promise<BoardResult<ViewAnswer>>;
  /** What the map hides to a viewer, asked as `viewAs` is. Changes nothing. */
  /** Searches with a character of the board; in a combat it takes the action of the turn. */
  search(request: SearchRequest): Promise<BoardResult<SearchAnswer>>;
  secrets(request: SecretsRequest): Promise<BoardResult<SecretsAnswer>>;
  /** Only for the game master. Acts on a zone that hides something; changes nothing a player reads until it is found. */
  secretAct(request: SecretActRequest): Promise<BoardResult<Record<string, never>>>;
  /** Only for the game master of the campaign, from a map of their own. The new board has the tokens of the map, none of them owned by anyone, with what the party sees from them. */
  create(request: CreateBoardRequest): Promise<BoardResult<CreatedBoard>>;
  /** Only for the game master of the campaign, from a map of their own library: the table goes to the board of the campaign made from that map, which is made first if there is none, and the group is shown it from the next time the table asks. */
  goToMap(campaignId: string, mapId: string): Promise<BoardResult<WentToMap>>;
  /** Only for the game master. Takes the tokens of the party from the board the group is on (`fromBoardId`, checked by the server, else the board of the campaign that holds real party tokens and was touched last) to this one, around its centre, in one step: their light, size, cover, owner, character, hidden flag and copies go with them. */
  transfer(
    boardId: string,
    version: number,
    fromBoardId?: string,
  ): Promise<BoardResult<TransferredGroup>>;
  /** Only for the game master. Puts on this board, around its centre and all or none, the characters cast at the table that have no token on any board of the campaign. */
  gather(boardId: string, version: number): Promise<BoardResult<GatheredParty>>;
  /** Only for the game master. The token must lie on the map and on no other token; the party sees at once what it sees from there. */
  place(request: PlaceTokenRequest): Promise<BoardResult<PlaceTokenAnswer>>;
  /** Only for the game master. As `place` for several tokens, all or none, with the party's sight worked out once with every one there. */
  placeMany(request: PlaceManyRequest): Promise<BoardResult<PlaceManyAnswer>>;
  /** Only for the game master. The group is shown this board from the next time the table asks; no board changes. */
  activate(boardId: string): Promise<BoardResult<ActivatedBoard>>;
  /** Only for the game master. The board goes with its tokens, fog, secrets and the combat on it; the chat, the characters and the map it was copied from stay. If the group played on it, the table is left with no active board. */
  deleteBoard(boardId: string): Promise<BoardResult<null>>;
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
  /** The boards of a campaign the person is shown, oldest first: a player is shown only the active one. */
  listBoards(campaignId: string): Promise<BoardResult<BoardSummary[]>>;
};
