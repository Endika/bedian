// Generated from src/server/board/secretsHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { looksForParty } from '../../domain/board/BoardToken.ts';
import type { Clue, GridMap, Zone, ZoneKind } from '../../domain/board/GridMap.ts';
import { hidingZones } from '../../domain/board/secrets/hidingCreatures.ts';
import { parseSecretsBody } from './boardBody.ts';
import type {
  BoardStore,
  CampaignRoles,
  SeatHolders,
  StoredMark,
  TrapRead,
  TrapStates,
} from './ports.ts';

export type SecretsError = 'invalid_request' | 'board_not_found' | 'player_not_found';

/** What a player is told of a zone their tokens found: where it is, what it is and the words of its clue, and nothing else. */
export type FoundZone = {
  id: string;
  kind: ZoneKind;
  cells: number[];
  clue?: Pick<Clue, 'text' | 'sense'>;
};

/** What the game master reads of a zone that hides something: all of it, with what each token made of it. */
export type SecretZone = {
  id: string;
  kind: ZoneKind;
  name: string;
  dc: number | null;
  skillId: string | null;
  cells: number[];
  marks: { tokenId: string; score: number; dc: number; found: boolean }[];
  clue?: Clue;
  /** What became of a zone that says what it does when somebody goes into it: whether it is armed, how often it went off and whether its effect is still to be written. */
  trap?: { armed: boolean; timesSprung: number; pending: boolean };
  /** The tokens that stepped on a zone that warns. */
  stepped?: string[];
};

/** What the game master reads of a creature that hides: where it is, how hard it is to notice and what each token made of it. */
export type HidingCreature = {
  tokenId: string;
  name: string;
  dc: number;
  cells: number[];
  marks: { tokenId: string; score: number; dc: number; found: boolean }[];
};

/** What a player is told of a creature their tokens noticed while it hides: that something stirred, and where they noticed it, and nothing of what it is or where it went. */
export type Stir = { id: string; cells: number[] };

/**
 * `view` says which of the two `zones` are: `'gm'` the whole picture, as the game master asked for it
 * as `'gm'`; `'found'` what the tokens of the viewer found, whoever the viewer is. `viewer` is what was asked for.
 */
export type SecretsReply =
  | {
      ok: true;
      version: number;
      viewer: string;
      view: 'gm';
      zones: SecretZone[];
      /** Written only when a creature hides with a difficulty. */
      hiding?: HidingCreature[];
    }
  | {
      ok: true;
      version: number;
      viewer: string;
      view: 'found';
      zones: FoundZone[];
      /** Written only when the tokens noticed a creature that hides. */
      stirs?: Stir[];
    }
  | { ok: false; error: SecretsError };

export type SecretsHandlerDeps = {
  store: BoardStore;
  roles: CampaignRoles;
  seats: SeatHolders;
  /** Without it a board has no traps and no triggers to tell of. */
  traps?: TrapStates;
};

/** Whose finds a view holds: everyone's with their numbers, or those of some tokens. */
export type SecretsScope = 'gm' | { tokenIds: ReadonlySet<string> };

/** The zones that can hide something: an area is only where the rest lies. */
const hides = ({ kind }: Zone): boolean => kind !== 'area';

/** Each creature that hides, with what each token made of it against the difficulty it has now: a score is kept, a difficulty may change. */
const hidingOf = (hiders: readonly Zone[], marks: readonly StoredMark[]): HidingCreature[] =>
  hiders.map(({ id, name, dc, cells }) => ({
    tokenId: id,
    name,
    dc: dc as number,
    cells: [...cells],
    marks: marks
      .filter(({ zoneId }) => zoneId === id)
      .map(({ tokenId, score }) => ({
        tokenId,
        score,
        dc: dc as number,
        found: score >= (dc as number),
      })),
  }));

/**
 * The places where one of the tokens noticed a creature that hides, which stay where they are when the creature moves on:
 * each once, with ids that are made up here in the order of the board and tell nothing of the creature. One that is
 * revealed no longer hides and leaves none.
 */
const stirsOf = (
  hiders: readonly Zone[],
  marks: readonly StoredMark[],
  tokenIds: ReadonlySet<string>,
): Stir[] => {
  const dcOf = new Map(hiders.map(({ id, dc }) => [id, dc as number]));
  const places = marks.flatMap(({ zoneId, tokenId, score, cells }) =>
    cells && tokenIds.has(tokenId) && score >= (dcOf.get(zoneId) ?? Number.POSITIVE_INFINITY)
      ? [[...cells]]
      : [],
  );
  return [...new Map(places.map((cells) => [String(cells), cells])).values()]
    .sort(([a], [b]) => (a as number) - (b as number))
    .map((cells, index) => ({ id: `stir-${index}`, cells }));
};

type ProjectedSecrets =
  | { view: 'gm'; zones: SecretZone[]; hiding?: HidingCreature[] }
  | { view: 'found'; zones: FoundZone[]; stirs?: Stir[] };

/**
 * The one place where what the map hides is cut down for whoever asks. The game master's scope gets every
 * zone that hides something, with the difficulty and every mark; any other scope gets only the zones where one of
 * its tokens met the difficulty, as `{id, kind, cells}` with the words and sense of its clue if it has one: no name,
 * difficulty, score, skill, mark or distance, and no way to tell a zone that was not found from one that is not there.
 * A trap that went off is where everybody saw it go off, so it is told to every scope as a zone that was found, without
 * its words if its tokens did not find it.
 */
export function projectSecrets(
  map: Pick<GridMap, 'zones'>,
  marks: readonly StoredMark[],
  scope: { tokenIds: ReadonlySet<string> },
  traps?: TrapRead,
): { view: 'found'; zones: FoundZone[] };
export function projectSecrets(
  map: Pick<GridMap, 'zones'>,
  marks: readonly StoredMark[],
  scope: SecretsScope,
  traps?: TrapRead,
  hiders?: readonly Zone[],
): ProjectedSecrets;
export function projectSecrets(
  map: Pick<GridMap, 'zones'>,
  marks: readonly StoredMark[],
  scope: SecretsScope,
  traps?: TrapRead,
  hiders: readonly Zone[] = [],
): ProjectedSecrets {
  const stateOf = new Map(traps?.states.map((state) => [state.zoneId, state]));
  if (scope === 'gm') {
    return {
      view: 'gm',
      ...(hiders.length > 0 && { hiding: hidingOf(hiders, marks) }),
      zones: map.zones.filter(hides).map(({ id, kind, name, dc, skillId, cells, clue, trap }) => {
        const state = stateOf.get(id);
        return {
          id,
          kind,
          name,
          dc,
          skillId,
          cells: [...cells],
          marks: marks
            .filter((mark) => mark.zoneId === id)
            .map(({ tokenId, score, dc: markDc, found }) => ({
              tokenId,
              score,
              dc: markDc,
              found,
            })),
          ...(clue && { clue: { ...clue } }),
          ...(trap && {
            trap: {
              armed: state?.armed ?? true,
              timesSprung: state?.timesSprung ?? 0,
              pending: state?.pendingKey != null,
            },
          }),
          ...(kind === 'trigger' && {
            stepped:
              traps?.stepped.filter((step) => step.zoneId === id).map(({ tokenId }) => tokenId) ??
              [],
          }),
        };
      }),
    };
  }
  const found = new Set(
    marks
      .filter(({ tokenId, found: met }) => met && scope.tokenIds.has(tokenId))
      .map(({ zoneId }) => zoneId),
  );
  const sprung = new Set(
    traps?.states.filter(({ timesSprung }) => timesSprung > 0).map(({ zoneId }) => zoneId),
  );
  const stirs = stirsOf(hiders, marks, scope.tokenIds);
  return {
    view: 'found',
    ...(stirs.length > 0 && { stirs }),
    zones: map.zones
      .filter((zone) => hides(zone) && (found.has(zone.id) || (zone.trap && sprung.has(zone.id))))
      .map(({ id, kind, cells, clue }) => ({
        id,
        kind,
        cells: [...cells],
        ...(clue && found.has(id) && { clue: { text: clue.text, sense: clue.sense } }),
      })),
  };
}

/**
 * Answers what a viewer knows of what the map of a board hides, as `board/view-as` answers what it shows,
 * with the same rights: a player may ask only as the party, only of the active board, and is told of what
 * their own tokens found; the game master may ask as `'gm'`, as the party (the tokens of the whole party) or
 * as a person of the campaign or the holder of a person seat (that person's tokens). Anyone else, or a board
 * that is not there, gets `board_not_found`. It writes nothing.
 */
export function createSecretsHandler({ store, roles, seats, traps }: SecretsHandlerDeps) {
  return async (userId: string, body: unknown): Promise<SecretsReply> => {
    const request = parseSecretsBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    const board = await store.load(request.boardId);
    const role = board ? await roles.roleOf(board.campaignId, userId) : null;
    if (
      !board ||
      role === null ||
      (role === 'player' && (request.viewer !== 'party' || !board.active))
    ) {
      return { ok: false, error: 'board_not_found' };
    }
    const { viewer } = request;
    if (
      viewer !== 'gm' &&
      viewer !== 'party' &&
      (await roles.roleOf(board.campaignId, viewer)) !== 'player' &&
      !(await seats.holdsSeat(board.campaignId, viewer))
    ) {
      return { ok: false, error: 'player_not_found' };
    }
    const person = role === 'player' ? userId : viewer;
    const wholeParty = viewer === 'party' && role === 'gm';
    const scoped = board.tokens.filter(
      (token) => looksForParty(token) && (wholeParty || token.ownerId === person),
    );
    const [marks, read] = await Promise.all([
      store.marksOf(board.id),
      traps?.read(board.id).catch(() => undefined),
    ]);
    return {
      ok: true,
      version: board.version,
      viewer,
      ...projectSecrets(
        board.map,
        marks,
        viewer === 'gm' ? 'gm' : { tokenIds: new Set(scoped.map(({ id }) => id)) },
        read,
        hidingZones(board.tokens, board.map.width),
      ),
    };
  };
}
