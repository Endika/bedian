// Generated from src/server/board/ports.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { WalkMemory, WalkPlan } from '../../domain/ambient/planWalks.ts';
import type { Town, Townsperson } from '../../domain/ambient/Town.ts';
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import type { Cell } from '../../domain/board/edges.ts';
import type { FogMemory } from '../../domain/board/fog/FogMemory.ts';
import type { GridMap } from '../../domain/board/GridMap.ts';
import type { HitPoints } from '../../domain/board/hitPoints.ts';
import type { TokenTraits } from '../../domain/board/TokenTraits.ts';
import type { TokenBars } from '../../domain/board/tokenBars.ts';
import type { CombatEvent, SheetChange, SpentChange, TokenChange } from '../combat/ports.ts';
import type { EventActor } from '../gamelog/ports.ts';
import type { BoardRole } from './playerView.ts';

/**
 * A board as the server reads it. `map` is the whole map, real secret doors and zones included, and
 * holds no tokens: the live ones are `tokens`.
 */
export type LoadedBoard = {
  id: string;
  campaignId: string;
  /** The rule profile of the campaign, which decides how movement is priced. */
  profileId: string;
  version: number;
  /** Whether the campaign plays on this board now: players are only given the active one. */
  active: boolean;
  map: GridMap;
  tokens: BoardToken[];
};

/** The ordinary people the game master wrote for the places of a campaign. */
export type Townsfolk = {
  /** The people of each place of the campaign that the map shows. */
  ofMap(campaignId: string, mapId: string): Promise<readonly Town[]>;
  /** Everybody, wherever they live. */
  ofCampaign(campaignId: string): Promise<readonly Townsperson[]>;
};

/** `stale` is a version other than the board's; `not_found` a board or token that is not there. */
export type WriteFailure = 'stale' | 'not_found' | 'unavailable';

export type WriteResult = { ok: true; version: number } | { ok: false; error: WriteFailure };

/**
 * What a walk provokes, worked out and written with the move: the changes of the creatures that were hurt, what the
 * reactions spent and the lines of the attacks, under the key of the first line, and whether the walker fell on the way.
 */
export type MoveAttack = {
  requestKey: string;
  tokens: TokenChange[];
  sheets: SheetChange[];
  spent: SpentChange[];
  events: CombatEvent[];
  fell: boolean;
};

/** What a move of a token that is in a combat spends of its turn, written with the move, and the attacks it provoked. */
export type MoveSpend = {
  combatId: string;
  round: number;
  position: number;
  feet: number;
  attack?: MoveAttack;
};

/** A move may also meet a combat whose turn has moved since the caller saw it. */
export type MoveWriteResult = WriteResult | { ok: false; error: 'turn_moved' };

/** What a token made of a zone as it walked: the best passive score it had there against the difficulty. `cells` is where a creature that hides stood when the token noticed it. */
export type ZoneMark = { zoneId: string; score: number; dc: number; cells?: readonly number[] };

/** What became of a trap: nothing for one that never went off, and armed or not, and what its effect is waiting for, for one that did. */
export type TrapState = {
  zoneId: string;
  armed: boolean;
  timesSprung: number;
  /** The token whose saving throw is still to be rolled, and the key its lines are written under; both or none. */
  pendingTokenId: string | null;
  pendingKey: string | null;
};

/** A zone of the kind `trigger` that a token has stepped on. */
export type SteppedZone = { zoneId: string; tokenId: string };

/** What the walk of a token meets of the zones that act when somebody goes into them: the traps' state and the triggers that were stepped on. */
export type TrapRead = { states: TrapState[]; stepped: SteppedZone[] };

/** A line of the record that a trap writes for everybody, and who signs it. */
export type TrapLine = { actor: EventActor; text: string };

/**
 * A trap that goes off with a move: `count` is the times its zone has gone off, this one included, `rearms` whether it is
 * armed again at once, `effectKey` the key under which its effect is written (null for a trap with no effect to work
 * out) and `lineKey` the one of its first line. It is written only if the trap is armed, has gone off `count - 1` times
 * and has no effect left to finish; otherwise the move is `stale`.
 */
export type SpringTrap = {
  zoneId: string;
  count: number;
  rearms: boolean;
  effectKey: string | null;
  lineKey: string;
  lines: readonly TrapLine[];
};

/** What a move writes of the zones that act when somebody goes into them, together with the move. */
export type WalkSecrets = { steps: readonly string[]; trap: SpringTrap | null };

/** What the game master does to a zone that hides something. */
export type ZoneAct = 'rearm' | 'disarm' | 'found';

/** The map a move writes when its token found secret doors: the whole one, and what players are shown of it. */
export type RevealedMap = { whole: GridMap; shown: GridMap };

/** A mark as the board keeps it: whose it is and whether it met the difficulty. */
export type StoredMark = ZoneMark & { tokenId: string; found: boolean };

/** What a search writes: the lines of its roll, the marks it made, and when a combat is on the turn it was made in and what it spends of it. */
export type SearchWrite = {
  campaignId: string;
  boardId: string;
  boardVersion: number;
  /** The key of the first line: asking again with it writes nothing. */
  requestKey: string;
  tokenId: string;
  events: readonly CombatEvent[];
  marks: readonly ZoneMark[];
  /** Whether a zone was met the difficulty of for the first time, which the version of the board tells. */
  found: boolean;
  turn?: { combatId: string; round: number; position: number; spent: readonly SpentChange[] };
  /** The map with the doors that the search found, and what the party sees with them; they are written with the rest. */
  doors?: RevealedMap & { sight: Sight };
};

/** Why a search was not written: the line was there already, the board or the turn is not what it was, or a combat began. */
export type SearchWriteResult =
  | { ok: true; version: number }
  | { ok: false; reason: 'replayed' | 'stale' | 'turn_moved' | 'combat_running' };

export type SearchStore = {
  /** Writes a search all or nothing, once for each `requestKey`. */
  write(search: SearchWrite): Promise<SearchWriteResult>;
};

/** Placing tokens may also meet the most tokens a board holds. */
export type PlaceFailure = WriteFailure | 'limit';

export type PlaceResult = { ok: true; version: number } | { ok: false; error: PlaceFailure };

/**
 * What the party makes out after a change: the cells in view now, which the store adds to what the
 * party remembers (it never takes a cell away), and the ids of the foes and neutrals in view, which
 * are the only ones of those sides that count as seen.
 */
export type Sight = { explored: FogMemory; seen: readonly string[] };

/** What a board is left with by a transfer: the map when a light moved with a token (null when none did), and what the party sees. */
export type TransferSide = {
  boardId: string;
  version: number;
  whole: GridMap | null;
  sight: Sight;
};

export type Transfer = {
  from: TransferSide;
  to: TransferSide;
  /** The tokens that go from the first board to the second, where they stand there. */
  moves: readonly { id: string; x: number; y: number }[];
};

export type TransferResult =
  { ok: true; fromVersion: number; toVersion: number } | { ok: false; error: WriteFailure };

export type BoardReader = {
  load(boardId: string): Promise<LoadedBoard | null>;
};

/** What the party remembers of a board. */
export type FogStore = {
  /**
   * What the party has ever seen of a board, for a map of that size: an empty memory when nothing is
   * stored or what is stored is for a map of another size.
   */
  loadFog(boardId: string, width: number, height: number): Promise<FogMemory>;
  /**
   * As `loadFog`, but a memory that is stored and cannot be read for a map of that size is
   * `'unreadable'` instead of empty, so that a write which replaces the memory never wipes it.
   */
  readFog(boardId: string, width: number, height: number): Promise<FogMemory | 'unreadable'>;
  /**
   * Replaces what the party remembers of the board with `explored` (this one may forget, where every
   * sight only adds), in one step and only if the board is still at `version`.
   */
  saveFog(boardId: string, explored: FogMemory, version: number): Promise<WriteResult>;
};

export type TokenWalker = {
  /**
   * Puts a token on a cell and records what the party sees from there, in one step and only if the
   * board is still at `version`; answers the new version. With `spend`, the feet are taken from the turn
   * of the combat in the same step, and only if that turn is still the one given. With `marks`, even
   * none, what the token noticed on the way is written in the same step, each mark only if its score is
   * better than the one kept for that token and zone; the version of the board, the notices and the
   * record move exactly as they do without them. With `doors` (only along with `marks`) the map is replaced
   * as `saveMap` does, after the move and in the same step: both are written or neither, and the
   * version and the notices move once more, as for any door that changes.
   */
  moveToken(
    boardId: string,
    tokenId: string,
    to: Cell,
    version: number,
    sight: Sight,
    spend?: MoveSpend,
    marks?: readonly ZoneMark[],
    doors?: RevealedMap,
    secrets?: WalkSecrets,
  ): Promise<MoveWriteResult>;
};

export type MarkReader = {
  /** What the tokens of a board have noticed of what the map hides, found or not. */
  marksOf(boardId: string): Promise<StoredMark[]>;
};

export type MapWriter = {
  /**
   * Replaces the whole map and what players are shown of it, and records what the party sees with
   * the doors as they are now, in one step and only if the board is still at `version`.
   */
  saveMap(
    boardId: string,
    whole: GridMap,
    shown: GridMap,
    version: number,
    sight: Sight,
  ): Promise<WriteResult>;
};

/** Which tokens stand on a board: those that come, go or change of board. */
export type TokenPlacement = {
  /**
   * Adds the tokens and records what the party sees with them there, in one step, with one move of the
   * version, and only if the board is still at `version`: all of them go on or none does. They are
   * stored as not seen: `sight` says which are.
   */
  placeTokens(
    boardId: string,
    tokens: readonly BoardToken[],
    version: number,
    sight: Sight,
  ): Promise<PlaceResult>;
  /**
   * Takes a token off the board and records what the party sees without it, in one step and only if
   * the board is still at `version`. `whole` is the whole map without the light the token carried,
   * or null when it carried none.
   */
  removeToken(
    boardId: string,
    tokenId: string,
    whole: GridMap | null,
    version: number,
    sight: Sight,
  ): Promise<WriteResult>;
  /**
   * Takes several tokens off the board at once and records what the party sees without them, in one
   * step with one move of the version and only if the board is still at `version`: they all go or
   * none does. They carry no light of the map.
   */
  removeTokens(
    boardId: string,
    tokenIds: readonly string[],
    version: number,
    sight: Sight,
  ): Promise<WriteResult>;
  /**
   * Moves tokens from one board of a campaign to another and records what the party sees of both, in one
   * step with one move of each version and only if both boards are still at the version they were read at:
   * the tokens keep their ids, so everything that belongs to a token goes with it.
   */
  transferTokens(transfer: Transfer): Promise<TransferResult>;
};

/** What is changed of a token that stays where it is. */
export type TokenWriter = {
  /**
   * Writes the side, the label, the owner, the hidden flag, the hit points, the conditions and the exhaustion of a token, and records what the party
   * sees, in one step and only if the board is still at `version`.
   */
  patchToken(
    boardId: string,
    token: BoardToken,
    version: number,
    sight: Sight,
  ): Promise<WriteResult>;
  /**
   * Puts the cover of the token on it, or takes it off when it has none, in one step with one move of the
   * version and only if the board is still at `version`. What players read of the token becomes its
   * shown face; the truth is kept where they cannot read it, or dropped when there is no cover.
   */
  coverToken(
    boardId: string,
    token: BoardToken,
    version: number,
    sight: Sight,
  ): Promise<WriteResult>;
  /** Replaces the bars of a token in one step, only if the board is still at `version`. */
  setBars(boardId: string, tokenId: string, bars: TokenBars, version: number): Promise<WriteResult>;
  /** Replaces the border colour of a token, or takes it away with null, in one step, only if the board is still at `version`. */
  setBorder(
    boardId: string,
    tokenId: string,
    color: string | null,
    version: number,
  ): Promise<WriteResult>;
  /** Sets how hard it is to notice a token that hides, or takes it away with null, and forgets what was noticed of it, in one step, only if the board is still at `version`. */
  setNoticeDc(
    boardId: string,
    tokenId: string,
    dc: number | null,
    version: number,
  ): Promise<WriteResult>;
};

/** Everything the boards are kept with. Whoever uses them asks only for the part it needs. */
export type BoardStore = BoardReader &
  FogStore &
  TokenWalker &
  MarkReader &
  MapWriter &
  TokenPlacement &
  TokenWriter;

export type WalkStore = {
  /** Where the wanderers of a board were put and the cell their walk left them on. */
  memories(boardId: string): Promise<WalkMemory[]>;
  /**
   * Writes the walk of a round and what the party sees after it, in one step and only if the board is
   * still at `version`: the board moves exactly one version, whether somebody walked or not. For an
   * answer of the table that was already walked for it writes nothing and answers the version as it is, unless
   * `again` is set, which walks it anyway.
   */
  apply(
    boardId: string,
    version: number,
    walk: WalkPlan,
    sight: Sight,
    again: boolean,
  ): Promise<WriteResult>;
  /**
   * Sets the route a patrol walks, starting it again from its first point, or takes it away with null. It
   * changes nothing a player is shown, so the board keeps its version.
   */
  setRoute(
    boardId: string,
    tokenId: string,
    route: readonly Cell[] | null,
  ): Promise<{ ok: true } | { ok: false; error: 'not_found' | 'unavailable' }>;
};

/** The campaign of the board plays on it from now on; `not_found` is a board that is not there. */
export type ActivateResult = { ok: true } | { ok: false; error: 'not_found' | 'unavailable' };

export type BoardActivator = {
  activate(boardId: string): Promise<ActivateResult>;
};

/** A character cast in a seat of a campaign, as the board reads it: what its token needs of the sheet and who moves it. */
export type CastCharacter = {
  characterId: string;
  name: string;
  /** The person in the seat, or the game master for a seat of the AI, whose companion the game master moves. */
  ownerId: string;
  traits: TokenTraits;
  /** The portrait the character has uploaded, and the stock one its sheet picks, as the board read gives them. */
  portraitAssetId: string | null;
  defaultPortrait: string | null;
};

export type CastRoster = {
  /** The characters among `characterIds` that are cast in a seat of the campaign, with a sheet the table can read; the rest are left out. */
  castOf(campaignId: string, characterIds: readonly string[]): Promise<CastCharacter[]>;
};

export type CastPlacement = {
  /** The characters cast in a seat of the campaign that have no token on any of its boards, in the order of the seats. */
  unplacedIn(campaignId: string): Promise<string[]>;
};

export type CampaignRoles = {
  /** The role of a person in a campaign, or null if they are not in it. */
  roleOf(campaignId: string, userId: string): Promise<BoardRole | null>;
};

export type SeatHolders = {
  /** Whether a person holds a person seat of the campaign, whatever their role in it. */
  holdsSeat(campaignId: string, userId: string): Promise<boolean>;
};

export type CampaignProfiles = {
  /** The rule profile of a campaign, or null if there is no such campaign. */
  profileOf(campaignId: string): Promise<string | null>;
};

/**
 * What the server needs to make a board: the whole map, what players are shown of it, the tokens it
 * starts with (`whole` holds none, but the lights they carry) and what the party sees of it.
 */
export type NewBoard = {
  campaignId: string;
  name: string;
  whole: GridMap;
  shown: GridMap;
  tokens: BoardToken[];
  explored: FogMemory;
  /** The map of the game master's library the board was copied from. */
  sourceMapId: string;
};

/** `limit` is a campaign that has all the boards it may have; `not_found` a campaign that is not there. */
export type CreateFailure = 'limit' | 'not_found' | 'unavailable';

export type CreateResult =
  { ok: true; boardId: string; version: number } | { ok: false; error: CreateFailure };

export type BoardCreator = {
  /** Stores the board, its secrets, its background, its tokens and the party's first sight in one step. */
  create(board: NewBoard): Promise<CreateResult>;
};

/** A map of a library with the name its owner gave it. */
export type LibraryMap = { name: string; map: GridMap };

export type MapLibrary = {
  /** A map of the person's own library, read and checked, or null if there is none such or it cannot be read. */
  load(ownerId: string, mapId: string): Promise<LibraryMap | null>;
};

export type BoardSources = {
  /** The newest board of the campaign made from the map, or null if there is none. */
  newestFrom(campaignId: string, mapId: string): Promise<string | null>;
};

export type PartyLocator = {
  /** The boards of the campaign other than `exceptId` that hold a token of the party that someone owns or a character stands for, the one touched last first. */
  holdingParty(campaignId: string, exceptId: string): Promise<string[]>;
};

export type Bestiary = {
  /** The average hit points of a creature of the bestiary of a rule profile, or null if it has none or the creature is not there. */
  averageHitPoints(profileId: string, monsterId: string): Promise<number | null>;
};

/** `unavailable` is a failed write; `not_found` a character that is not there. */
export type SheetWriteResult = { ok: true } | { ok: false; error: 'not_found' | 'unavailable' };

/** The conditions a token may carry under a rule profile, as a profile lists them. */
export type ConditionCatalog = {
  /** The ids of the conditions of the profile a token carries one by one, or null for a profile that is not known. Exhaustion is a level, not one of them. */
  idsOf(profileId: string): Promise<readonly string[] | null>;
};

export type SkillBonusSource = {
  /**
   * The bonus of every skill of the profile for a token: that of its sheet, or of its creature of the
   * bestiary, or 0 in all of them when it has neither. Throws when a sheet it has cannot be read.
   */
  of(
    profileId: string,
    token: Pick<BoardToken, 'characterId' | 'monsterId'>,
  ): Promise<ReadonlyMap<string, number>>;
};

export type PartyVitals = {
  /**
   * The hit points of the characters among `characterIds` whose sheet the table can read: what is left
   * on the sheet and the most the rules give the character. A character that cannot be read is left out.
   */
  of(profileId: string, characterIds: readonly string[]): Promise<ReadonlyMap<string, HitPoints>>;
  /** Writes what is left of the hit points on a sheet, which is the only number of them a sheet keeps. */
  setCurrent(characterId: string, current: number): Promise<SheetWriteResult>;
};

/**
 * Where a token stands in the combat of its board. `none` is no combat on the board; `outside` a combat the token
 * is not in the order of; `waiting` one whose turn is another's; `turn` its own turn, with the feet it has left
 * to walk and whether it is on the ground, which it must get up from first.
 */
export type TurnStanding =
  | { kind: 'none' }
  | { kind: 'outside' }
  | { kind: 'waiting' }
  | { kind: 'unavailable' }
  | {
      kind: 'turn';
      combatId: string;
      round: number;
      position: number;
      remainingFeet: number;
      prone: boolean;
    };

export type CombatTurns = {
  standing(board: LoadedBoard, token: BoardToken): Promise<TurnStanding>;
};

/** What walking the cells of a path provokes: the cells it walks before it falls, and the board as the attacks leave it. */
export type WalkReaction = {
  /** How many of the cells it walks: all of them, or those before the one it falls on. */
  steps: number;
  /** The tokens of the board after the attacks, the walker where it stood. */
  tokens: BoardToken[];
  attack: MoveAttack;
};

/** The state of the zones that act when somebody goes into them, and what the game master does to them. */
export type TrapStates = {
  read(boardId: string): Promise<TrapRead>;
  /** The effect of the trap `key` is done: nothing is left to finish. */
  settle(boardId: string, zoneId: string, key: string): Promise<void>;
  /** Rearms or disarms a trap, or marks a zone as found by `tokenIds` with difficulty `dc`. Says whether the board is there. */
  act(
    boardId: string,
    zoneId: string,
    what: ZoneAct,
    marking: { dc: number; tokenIds: readonly string[] },
  ): Promise<boolean>;
};

export type WalkReply = { ok: true; walk: WalkReaction | null } | { ok: false };

export type WalkReactions = {
  /**
   * The attacks that the creatures of the combat make on `token` as it walks `cells` in its own turn, worked out and
   * not written; `key` is the one of the step that asks for the walk, if it is one. Nothing when none is made.
   */
  along(input: {
    board: LoadedBoard;
    token: BoardToken;
    cells: readonly Cell[];
    key?: string | undefined;
  }): Promise<WalkReply>;
};
