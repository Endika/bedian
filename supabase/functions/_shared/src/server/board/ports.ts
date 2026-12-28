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

/** The whole map, secrets included, holding no tokens. */
export type LoadedBoard = {
  id: string;
  campaignId: string;
  profileId: string;
  version: number;
  /** Players are only given the active board. */
  active: boolean;
  map: GridMap;
  tokens: BoardToken[];
};

export type Townsfolk = {
  ofMap(campaignId: string, mapId: string): Promise<readonly Town[]>;
  ofCampaign(campaignId: string): Promise<readonly Townsperson[]>;
};

/** `stale` is another version than the board's; `not_found` a missing board or token. */
export type WriteFailure = 'stale' | 'not_found' | 'unavailable';

export type WriteResult = { ok: true; version: number } | { ok: false; error: WriteFailure };

/** `requestKey` is that of the first line. */
export type MoveAttack = {
  requestKey: string;
  tokens: TokenChange[];
  sheets: SheetChange[];
  spent: SpentChange[];
  events: CombatEvent[];
  fell: boolean;
};

export type MoveSpend = {
  combatId: string;
  round: number;
  position: number;
  feet: number;
  attack?: MoveAttack;
};

export type MoveWriteResult = WriteResult | { ok: false; error: 'turn_moved' };

/** The best passive score against `dc`; `cells` is where a hiding creature stood when noticed. */
export type ZoneMark = { zoneId: string; score: number; dc: number; cells?: readonly number[] };

/** Armed or not, and what its effect waits for; a trap that never went off has none. */
export type TrapState = {
  zoneId: string;
  armed: boolean;
  timesSprung: number;
  /** The token whose saving throw is pending and the key of its lines; both or none. */
  pendingTokenId: string | null;
  pendingKey: string | null;
};

export type SteppedZone = { zoneId: string; tokenId: string };

export type TrapRead = { states: TrapState[]; stepped: SteppedZone[] };

export type TrapLine = { actor: EventActor; text: string };

/** Written only if it has gone off `count - 1` times, else the move is `stale`. */
export type SpringTrap = {
  zoneId: string;
  count: number;
  rearms: boolean;
  effectKey: string | null;
  lineKey: string;
  lines: readonly TrapLine[];
};

export type WalkSecrets = { steps: readonly string[]; trap: SpringTrap | null };

export type ZoneAct = 'rearm' | 'disarm' | 'found';

export type RevealedMap = { whole: GridMap; shown: GridMap };

export type StoredMark = ZoneMark & { tokenId: string; found: boolean };

export type SearchWrite = {
  campaignId: string;
  boardId: string;
  boardVersion: number;
  /** Asking again with it writes nothing. */
  requestKey: string;
  tokenId: string;
  events: readonly CombatEvent[];
  marks: readonly ZoneMark[];
  /** A zone met for the first time, which moves the board version. */
  found: boolean;
  turn?: { combatId: string; round: number; position: number; spent: readonly SpentChange[] };
  doors?: RevealedMap & { sight: Sight };
};

export type SearchWriteResult =
  | { ok: true; version: number }
  | { ok: false; reason: 'replayed' | 'stale' | 'turn_moved' | 'combat_running' };

export type SearchStore = {
  /** All or nothing, once per `requestKey`. */
  write(search: SearchWrite): Promise<SearchWriteResult>;
};

/** `limit` is the most tokens a board holds. */
export type PlaceFailure = WriteFailure | 'limit';

export type PlaceResult = { ok: true; version: number } | { ok: false; error: PlaceFailure };

/** `explored` is only ever added; `seen` lists the only foes and neutrals in sight. */
export type Sight = { explored: FogMemory; seen: readonly string[] };

/** The map is null when no light moved with a token. */
export type TransferSide = {
  boardId: string;
  version: number;
  whole: GridMap | null;
  sight: Sight;
};

export type Transfer = {
  from: TransferSide;
  to: TransferSide;
  moves: readonly { id: string; x: number; y: number }[];
};

export type TransferResult =
  { ok: true; fromVersion: number; toVersion: number } | { ok: false; error: WriteFailure };

export type BoardReader = {
  load(boardId: string): Promise<LoadedBoard | null>;
};

export type FogStore = {
  /** Empty when nothing is stored or it is for another map size. */
  loadFog(boardId: string, width: number, height: number): Promise<FogMemory>;
  /** `'unreadable'` rather than empty, so a write that replaces the memory never wipes it. */
  readFog(boardId: string, width: number, height: number): Promise<FogMemory | 'unreadable'>;
  /** Unlike a sight update, this may forget; only if the board is still at `version`. */
  saveFog(boardId: string, explored: FogMemory, version: number): Promise<WriteResult>;
};

export type TokenWalker = {
  /** All in one step at `version`; `marks` keep only better scores; `doors` needs `marks`. */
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
  marksOf(boardId: string): Promise<StoredMark[]>;
};

export type MapWriter = {
  /** One step, only if the board is still at `version`. */
  saveMap(
    boardId: string,
    whole: GridMap,
    shown: GridMap,
    version: number,
    sight: Sight,
  ): Promise<WriteResult>;
};

export type TokenPlacement = {
  /** Added as unseen; `sight` says which are seen. */
  placeTokens(
    boardId: string,
    tokens: readonly BoardToken[],
    version: number,
    sight: Sight,
  ): Promise<PlaceResult>;
  /** `whole` is the map without the token's light, null when it carried none. */
  removeToken(
    boardId: string,
    tokenId: string,
    whole: GridMap | null,
    version: number,
    sight: Sight,
  ): Promise<WriteResult>;
  /** All or none, one version move, only at `version`; they carry no light of the map. */
  removeTokens(
    boardId: string,
    tokenIds: readonly string[],
    version: number,
    sight: Sight,
  ): Promise<WriteResult>;
  /** Both boards must be at the versions read; tokens keep their ids. */
  transferTokens(transfer: Transfer): Promise<TransferResult>;
};

export type TokenWriter = {
  /** One step, only if the board is still at `version`. */
  patchToken(
    boardId: string,
    token: BoardToken,
    version: number,
    sight: Sight,
  ): Promise<WriteResult>;
  /** The truth is kept where players cannot read it. */
  coverToken(
    boardId: string,
    token: BoardToken,
    version: number,
    sight: Sight,
  ): Promise<WriteResult>;
  /** One step, only at `version`. */
  setBars(boardId: string, tokenId: string, bars: TokenBars, version: number): Promise<WriteResult>;
  /** Null takes it away; only at `version`. */
  setBorder(
    boardId: string,
    tokenId: string,
    color: string | null,
    version: number,
  ): Promise<WriteResult>;
  /** Also forgets what was noticed of the token; only at `version`. */
  setNoticeDc(
    boardId: string,
    tokenId: string,
    dc: number | null,
    version: number,
  ): Promise<WriteResult>;
};

export type BoardStore = BoardReader &
  FogStore &
  TokenWalker &
  MarkReader &
  MapWriter &
  TokenPlacement &
  TokenWriter;

export type WalkStore = {
  memories(boardId: string): Promise<WalkMemory[]>;
  /** `again` walks even if this answer was already walked for. */
  apply(
    boardId: string,
    version: number,
    walk: WalkPlan,
    sight: Sight,
    again: boolean,
  ): Promise<WriteResult>;
  /** Players see nothing of it, so the version stays. */
  setRoute(
    boardId: string,
    tokenId: string,
    route: readonly Cell[] | null,
  ): Promise<{ ok: true } | { ok: false; error: 'not_found' | 'unavailable' }>;
};

export type ActivateResult = { ok: true } | { ok: false; error: 'not_found' | 'unavailable' };

export type BoardActivator = {
  activate(boardId: string): Promise<ActivateResult>;
};

export type CastCharacter = {
  characterId: string;
  name: string;
  /** For an AI seat, the game master, who moves its companion. */
  ownerId: string;
  traits: TokenTraits;
  portraitAssetId: string | null;
  defaultPortrait: string | null;
};

export type CastRoster = {
  /** Those without a seat or a readable sheet are left out. */
  castOf(campaignId: string, characterIds: readonly string[]): Promise<CastCharacter[]>;
};

export type CastPlacement = {
  /** In seat order. */
  unplacedIn(campaignId: string): Promise<string[]>;
};

export type CampaignRoles = {
  /** Null if they are not in it. */
  roleOf(campaignId: string, userId: string): Promise<BoardRole | null>;
};

export type SeatHolders = {
  /** Whatever their role. */
  holdsSeat(campaignId: string, userId: string): Promise<boolean>;
};

export type CampaignProfiles = {
  /** Null if there is no such campaign. */
  profileOf(campaignId: string): Promise<string | null>;
};

/** `whole` holds no tokens, but holds their lights. */
export type NewBoard = {
  campaignId: string;
  name: string;
  whole: GridMap;
  shown: GridMap;
  tokens: BoardToken[];
  explored: FogMemory;
  sourceMapId: string;
};

/** `limit` is a campaign that has all the boards it may have. */
export type CreateFailure = 'limit' | 'not_found' | 'unavailable';

export type CreateResult =
  | { ok: true; boardId: string; version: number; reused?: boolean }
  | { ok: false; error: CreateFailure };

export type BoardCreator = {
  /** One step. `reused` is the board the campaign already had of that map: it never has two. */
  create(board: NewBoard): Promise<CreateResult>;
};

export type LibraryMap = { name: string; map: GridMap };

export type MapLibrary = {
  /** Null when there is none or it cannot be read. */
  load(ownerId: string, mapId: string): Promise<LibraryMap | null>;
};

export type BoardSources = {
  newestFrom(campaignId: string, mapId: string): Promise<string | null>;
};

export type PartyLocator = {
  /** Only party tokens with an owner or a character count; last touched first. */
  holdingParty(campaignId: string, exceptId: string): Promise<string[]>;
};

export type Bestiary = {
  averageHitPoints(profileId: string, monsterId: string): Promise<number | null>;
};

/** `not_found` is a missing character. */
export type SheetWriteResult = { ok: true } | { ok: false; error: 'not_found' | 'unavailable' };

export type ConditionCatalog = {
  /** Null for an unknown profile; exhaustion is a level, not one of them. */
  idsOf(profileId: string): Promise<readonly string[] | null>;
};

export type SkillBonusSource = {
  /** Zeros with no sheet or creature; throws on an unreadable sheet. */
  of(
    profileId: string,
    token: Pick<BoardToken, 'characterId' | 'monsterId'>,
  ): Promise<ReadonlyMap<string, number>>;
};

export type PartyVitals = {
  /** Unreadable characters are left out. */
  of(profileId: string, characterIds: readonly string[]): Promise<ReadonlyMap<string, HitPoints>>;
  /** A sheet keeps only the current hit points. */
  setCurrent(characterId: string, current: number): Promise<SheetWriteResult>;
};

/** `outside`: not in the order; `waiting`: another's turn; `prone`: must stand first. */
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

export type WalkReaction = {
  /** Those before the one it falls on, else all. */
  steps: number;
  /** The walker is still where it stood. */
  tokens: BoardToken[];
  attack: MoveAttack;
};

export type TrapStates = {
  read(boardId: string): Promise<TrapRead>;
  /** The effect of trap `key` is done. */
  settle(boardId: string, zoneId: string, key: string): Promise<void>;
  /** False if the board is not there. */
  act(
    boardId: string,
    zoneId: string,
    what: ZoneAct,
    marking: { dc: number; tokenIds: readonly string[] },
  ): Promise<boolean>;
};

export type WalkReply = { ok: true; walk: WalkReaction | null } | { ok: false };

export type WalkReactions = {
  /** Worked out, not written; undefined when none is made. */
  along(input: {
    board: LoadedBoard;
    token: BoardToken;
    cells: readonly Cell[];
    key?: string | undefined;
  }): Promise<WalkReply>;
};
