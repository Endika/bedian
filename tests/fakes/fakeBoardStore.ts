import { TOKEN_CONDITIONS } from '../../src/application/board/table/conditionLabels';
import type { Cell } from '../../src/domain/board/edges';
import { emptyFog, type FogMemory } from '../../src/domain/board/fog/FogMemory';
import type { GridMap } from '../../src/domain/board/GridMap';
import type { HitPoints } from '../../src/domain/board/hitPoints';
import type { BoardRole } from '../../src/server/board/playerView';
import type {
  ActivateResult,
  Bestiary,
  BoardActivator,
  BoardStore,
  CampaignProfiles,
  CampaignRoles,
  CastCharacter,
  CastRoster,
  LoadedBoard,
  MoveSpend,
  MoveWriteResult,
  PartyVitals,
  PlaceFailure,
  SeatHolders,
  Sight,
  StoredMark,
  WalkSecrets,
  WriteFailure,
  ZoneMark,
} from '../../src/server/board/ports';

/** The conditions of the SRD profile, and none for a profile that is not known. */
export const conditionIds = async (profileId: string) =>
  profileId === 'srd-5.2' ? TOKEN_CONDITIONS.map(({ id }) => id) : null;

export type FakeBoardStore = BoardStore &
  BoardActivator &
  CampaignRoles &
  SeatHolders &
  CampaignProfiles &
  CastRoster &
  Bestiary &
  PartyVitals & {
    board: LoadedBoard;
    /** The characters cast at the table, which a token may be made from. */
    cast: CastCharacter[];
    /** The average hit points of the creatures of the bestiary, by slug. */
    averages: Map<string, number>;
    /** The hit points on the sheets of the characters, by id. */
    sheets: Map<string, HitPoints>;
    /** The characters whose sheet was written, in order, with what is left. */
    sheetWrites: { characterId: string; current: number }[];
    /** The next write to a sheet fails in this way. */
    failNextSheetWrite(error: 'not_found' | 'unavailable'): void;
    /** What players were last shown of the map, as saved. */
    shown: GridMap | null;
    moves: { tokenId: string; to: Cell; version: number }[];
    /** What the marks of each move were as the move was given them, `undefined` for a move that sent none, in order. */
    markWrites: (readonly ZoneMark[] | undefined)[];
    secretWrites: (WalkSecrets | undefined)[];
    /** What the tokens have noticed, as the table of marks keeps it. */
    marks: StoredMark[];
    /** The next read of the marks fails. */
    failNextMarks(): void;
    /** What the moves took from a turn, in order. */
    spends: MoveSpend[];
    /**
     * Where the attacks that a move provoked are written, as the database function writes them with the move: it says
     * whether their key was used already, and writes them once the board has moved to `version`.
     */
    attackSink: {
      used(key: string): boolean;
      write(tokenId: string, spend: MoveSpend, version: number): Promise<void>;
    } | null;
    /** How many writes took tokens on, off or changed one: a batch is one. */
    tokenWrites: number;
    /** The boards the campaign was told to play on, in order. */
    activations: string[];
    /** The next activation fails in this way. */
    failNextActivate(error: Extract<ActivateResult, { ok: false }>['error']): void;
    /** What the party remembers of the board: the union of every sight saved so far. */
    fog: FogMemory;
    /** The stored memory cannot be read, as if the row were corrupt. */
    fogUnreadable: boolean;
    saves: number;
    /** How many moves also wrote a map with the doors their token found. */
    doorWrites: number;
    /** The next write fails as if someone else had got in first, or in any other way. */
    failNextWrite(error: WriteFailure): void;
    /** The next move finds the turn of its combat gone on. */
    failNextMoveTurn(): void;
    /** The next token to be placed fails in this way, the limit of the database included. */
    failNextPlace(error: PlaceFailure): void;
    setRole(userId: string, role: BoardRole): void;
    /** Gives the person a person seat of the campaign, whatever their role. */
    seat(userId: string): void;
  };

/**
 * An in-memory board with the semantics of the database functions: a version check, then a bump. The
 * bump is always 1, but the database moves the version once for the write and once more for every
 * foe or neutral whose visibility the sight changes, so only trust that the version goes up.
 */
export function createFakeBoardStore(initial: LoadedBoard): FakeBoardStore {
  const roles = new Map<string, BoardRole>();
  const seated = new Set<string>();
  let failure: WriteFailure | null = null;
  let turnGone = false;
  let marksFailing = false;
  let placeFailure: PlaceFailure | null = null;
  let sheetFailure: 'not_found' | 'unavailable' | null = null;
  let activateFailure: Extract<ActivateResult, { ok: false }>['error'] | null = null;
  const takeFailure = () => {
    const taken = failure;
    failure = null;
    return taken;
  };
  const record = (sight: Sight) => {
    store.fog = {
      ...store.fog,
      bits: store.fog.bits.map((byte, index) => byte | (sight.explored.bits[index] as number)),
    };
    for (const token of store.board.tokens) {
      if (token.side === 'foe' || token.side === 'neutral') {
        token.visibleToParty = sight.seen.includes(token.id);
      }
    }
  };
  const store: FakeBoardStore = {
    board: structuredClone(initial),
    cast: [],
    averages: new Map(),
    sheets: new Map(),
    sheetWrites: [],
    failNextSheetWrite: (error) => {
      sheetFailure = error;
    },
    averageHitPoints: async (_profileId, monsterId) => store.averages.get(monsterId) ?? null,
    of: async (_profileId, ids) =>
      new Map([...store.sheets].filter(([characterId]) => ids.includes(characterId))),
    async setCurrent(characterId, current) {
      const error = sheetFailure;
      sheetFailure = null;
      if (error) return { ok: false, error };
      store.sheetWrites.push({ characterId, current });
      const sheet = store.sheets.get(characterId);
      if (sheet) store.sheets.set(characterId, { ...sheet, current });
      return { ok: true };
    },
    shown: null,
    moves: [],
    markWrites: [],
    secretWrites: [],
    marks: [],
    failNextMarks: () => {
      marksFailing = true;
    },
    async marksOf() {
      if (marksFailing) {
        marksFailing = false;
        throw new Error('marks lookup failed');
      }
      return structuredClone(store.marks);
    },
    spends: [],
    attackSink: null,
    fog: emptyFog(initial.map.width, initial.map.height),
    saves: 0,
    doorWrites: 0,
    fogUnreadable: false,
    tokenWrites: 0,
    activations: [],
    failNextActivate: (error) => {
      activateFailure = error;
    },
    failNextMoveTurn: () => {
      turnGone = true;
    },
    failNextWrite: (error) => {
      failure = error;
    },
    failNextPlace: (error) => {
      placeFailure = error;
    },
    setRole: (userId, role) => roles.set(userId, role),
    seat: (userId) => seated.add(userId),
    holdsSeat: async (campaignId, userId) =>
      campaignId === store.board.campaignId && seated.has(userId),
    roleOf: async (campaignId, userId) =>
      campaignId === store.board.campaignId ? (roles.get(userId) ?? null) : null,
    profileOf: async (campaignId) =>
      campaignId === store.board.campaignId ? store.board.profileId : null,
    castOf: async (campaignId, ids) =>
      campaignId === store.board.campaignId
        ? store.cast.filter(({ characterId }) => ids.includes(characterId))
        : [],
    loadFog: async () => structuredClone(store.fog),
    readFog: async () => (store.fogUnreadable ? 'unreadable' : structuredClone(store.fog)),
    load: async (boardId) => (boardId === store.board.id ? structuredClone(store.board) : null),
    async moveToken(
      boardId,
      tokenId,
      to,
      version,
      sight,
      spend,
      marks,
      doors,
      secrets,
    ): Promise<MoveWriteResult> {
      if (turnGone) {
        turnGone = false;
        return { ok: false, error: 'turn_moved' };
      }
      const error = takeFailure();
      if (error) return { ok: false, error };
      const token = store.board.tokens.find((candidate) => candidate.id === tokenId);
      if (boardId !== store.board.id || !token) return { ok: false, error: 'not_found' };
      if (version !== store.board.version) return { ok: false, error: 'stale' };
      if (spend?.attack && store.attackSink?.used(spend.attack.requestKey)) {
        return { ok: false, error: 'stale' };
      }
      store.moves.push({ tokenId, to, version });
      store.markWrites.push(marks);
      store.secretWrites.push(secrets);
      for (const mark of marks ?? []) {
        const kept = store.marks.find(
          (other) => other.tokenId === tokenId && other.zoneId === mark.zoneId,
        );
        if (!kept) store.marks.push({ ...mark, tokenId, found: mark.score >= mark.dc });
        else if (mark.score > kept.score || String(mark.cells) !== String(kept.cells))
          Object.assign(kept, mark, { found: mark.score >= mark.dc });
      }
      if (spend) store.spends.push(spend);
      token.x = to.x;
      token.y = to.y;
      record(sight);
      store.board.version += 1;
      if (spend?.attack) await store.attackSink?.write(tokenId, spend, store.board.version);
      if (doors) {
        store.board.map = structuredClone(doors.whole);
        store.shown = structuredClone(doors.shown);
        store.doorWrites += 1;
        store.board.version += 1;
      }
      return { ok: true, version: store.board.version };
    },
    async saveFog(boardId, explored, version) {
      const error = takeFailure();
      if (error) return { ok: false, error };
      if (boardId !== store.board.id) return { ok: false, error: 'not_found' };
      if (version !== store.board.version) return { ok: false, error: 'stale' };
      store.fog = structuredClone(explored);
      store.board.version += 1;
      return { ok: true, version: store.board.version };
    },
    async saveMap(boardId, whole, shown, version, sight) {
      const error = takeFailure();
      if (error) return { ok: false, error };
      if (boardId !== store.board.id) return { ok: false, error: 'not_found' };
      if (version !== store.board.version) return { ok: false, error: 'stale' };
      store.board.map = structuredClone(whole);
      store.shown = structuredClone(shown);
      store.saves += 1;
      record(sight);
      store.board.version += 1;
      return { ok: true, version: store.board.version };
    },
    async activate(boardId) {
      const error = activateFailure;
      activateFailure = null;
      if (error) return { ok: false, error };
      if (boardId !== store.board.id) return { ok: false, error: 'not_found' };
      store.board.active = true;
      store.activations.push(boardId);
      return { ok: true };
    },
    async placeTokens(boardId, tokens, version, sight) {
      const error = placeFailure ?? takeFailure();
      placeFailure = null;
      if (error) return { ok: false, error };
      if (boardId !== store.board.id) return { ok: false, error: 'not_found' };
      if (version !== store.board.version) return { ok: false, error: 'stale' };
      store.board.tokens.push(...structuredClone([...tokens]));
      store.tokenWrites += 1;
      record(sight);
      store.board.version += 1;
      return { ok: true, version: store.board.version };
    },
    async removeToken(boardId, tokenId, whole, version, sight) {
      const error = takeFailure();
      if (error) return { ok: false, error };
      const index = store.board.tokens.findIndex((candidate) => candidate.id === tokenId);
      if (boardId !== store.board.id || index < 0) return { ok: false, error: 'not_found' };
      if (version !== store.board.version) return { ok: false, error: 'stale' };
      const [removed] = store.board.tokens.splice(index, 1);
      store.board.tokens = store.board.tokens.filter((token) => token.copyOf !== removed?.id);
      if (whole) store.board.map = structuredClone(whole);
      store.tokenWrites += 1;
      record(sight);
      store.board.version += 1;
      return { ok: true, version: store.board.version };
    },
    async coverToken(boardId, token, version, sight) {
      const error = takeFailure();
      if (error) return { ok: false, error };
      const current = store.board.tokens.find((candidate) => candidate.id === token.id);
      if (boardId !== store.board.id || !current) return { ok: false, error: 'not_found' };
      if (version !== store.board.version) return { ok: false, error: 'stale' };
      current.cover = token.cover ? { ...token.cover } : null;
      store.tokenWrites += 1;
      record(sight);
      store.board.version += 1;
      return { ok: true, version: store.board.version };
    },
    async transferTokens() {
      return { ok: false, error: 'unavailable' };
    },

    async removeTokens(boardId, tokenIds, version, sight) {
      const error = takeFailure();
      if (error) return { ok: false, error };
      if (boardId !== store.board.id) return { ok: false, error: 'not_found' };
      if (version !== store.board.version) return { ok: false, error: 'stale' };
      store.board.tokens = store.board.tokens.filter((token) => !tokenIds.includes(token.id));
      store.tokenWrites += 1;
      record(sight);
      store.board.version += 1;
      return { ok: true, version: store.board.version };
    },
    async patchToken(boardId, token, version, sight) {
      const error = takeFailure();
      if (error) return { ok: false, error };
      const current = store.board.tokens.find((candidate) => candidate.id === token.id);
      if (boardId !== store.board.id || !current) return { ok: false, error: 'not_found' };
      if (version !== store.board.version) return { ok: false, error: 'stale' };
      Object.assign(current, {
        side: token.side,
        hidden: token.hidden,
        label: token.label,
        ownerId: token.ownerId,
        ambientScript: token.ambientScript,
        hpCurrent: token.hpCurrent,
        hpMax: token.hpMax,
        conditions: token.conditions,
        exhaustion: token.exhaustion,
      });
      store.tokenWrites += 1;
      record(sight);
      store.board.version += 1;
      return { ok: true, version: store.board.version };
    },
    async setBars(boardId, tokenId, bars, version) {
      const error = takeFailure();
      if (error) return { ok: false, error };
      const current = store.board.tokens.find((candidate) => candidate.id === tokenId);
      if (boardId !== store.board.id || !current) return { ok: false, error: 'not_found' };
      if (version !== store.board.version) return { ok: false, error: 'stale' };
      current.bars = bars;
      store.tokenWrites += 1;
      store.board.version += 1;
      return { ok: true, version: store.board.version };
    },
    async setBorder(boardId, tokenId, color, version) {
      const error = takeFailure();
      if (error) return { ok: false, error };
      const current = store.board.tokens.find((candidate) => candidate.id === tokenId);
      if (boardId !== store.board.id || !current) return { ok: false, error: 'not_found' };
      if (version !== store.board.version) return { ok: false, error: 'stale' };
      current.borderColor = color;
      store.tokenWrites += 1;
      store.board.version += 1;
      return { ok: true, version: store.board.version };
    },
    async setNoticeDc(boardId, tokenId, dc, version) {
      const error = takeFailure();
      if (error) return { ok: false, error };
      const current = store.board.tokens.find((candidate) => candidate.id === tokenId);
      if (boardId !== store.board.id || !current) return { ok: false, error: 'not_found' };
      if (version !== store.board.version) return { ok: false, error: 'stale' };
      current.noticeDc = dc;
      store.marks = store.marks.filter((mark) => mark.zoneId !== tokenId);
      store.tokenWrites += 1;
      store.board.version += 1;
      return { ok: true, version: store.board.version };
    },
  };
  return store;
}
