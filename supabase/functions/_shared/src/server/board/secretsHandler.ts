// Generated from src/server/board/secretsHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { looksForParty } from '../../domain/board/BoardToken.ts';
import type { Clue, GridMap, Zone, ZoneKind } from '../../domain/board/GridMap.ts';
import { hidingZones } from '../../domain/board/secrets/hidingCreatures.ts';
import { boardFor, canBeSeenAs } from './boardAccess.ts';
import { parseSecretsBody } from './boardBody.ts';
import type {
  BoardReader,
  CampaignRoles,
  MarkReader,
  SeatHolders,
  StoredMark,
  TrapRead,
  TrapStates,
} from './ports.ts';

export type SecretsError = 'invalid_request' | 'board_not_found' | 'player_not_found';

/** All a player is told of a zone their tokens found. */
export type FoundZone = {
  id: string;
  kind: ZoneKind;
  cells: number[];
  clue?: Pick<Clue, 'text' | 'sense'>;
};

export type SecretZone = {
  id: string;
  kind: ZoneKind;
  name: string;
  dc: number | null;
  skillId: string | null;
  cells: number[];
  marks: { tokenId: string; score: number; dc: number; found: boolean }[];
  clue?: Clue;
  /** `pending`: its effect is still to be written. */
  trap?: { armed: boolean; timesSprung: number; pending: boolean };
  stepped?: string[];
};

export type HidingCreature = {
  tokenId: string;
  name: string;
  dc: number;
  cells: number[];
  marks: { tokenId: string; score: number; dc: number; found: boolean }[];
};

/** Nothing of what it is or where it went. */
export type Stir = { id: string; cells: number[] };

/** `view` says which `zones` these are; `viewer` is what was asked for. */
export type SecretsReply =
  | {
      ok: true;
      version: number;
      viewer: string;
      view: 'gm';
      zones: SecretZone[];
      hiding?: HidingCreature[];
    }
  | {
      ok: true;
      version: number;
      viewer: string;
      view: 'found';
      zones: FoundZone[];
      stirs?: Stir[];
    }
  | { ok: false; error: SecretsError };

export type SecretsHandlerDeps = {
  store: BoardReader & MarkReader;
  roles: CampaignRoles;
  seats: SeatHolders;
  /** Without it a board has no traps or triggers. */
  traps?: TrapStates;
};

export type SecretsScope = 'gm' | { tokenIds: ReadonlySet<string> };

/** An area only says where the rest lies. */
const hides = ({ kind }: Zone): boolean => kind !== 'area';

/** Scores are kept; the difficulty shown is the current one. */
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

/** Ids are made up, so they tell nothing of the creature. */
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

/** The one cut of hidden map content: an unfound zone must look like no zone. */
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

/** Players may ask only as the party and of the active board. */
export function createSecretsHandler({ store, roles, seats, traps }: SecretsHandlerDeps) {
  return async (userId: string, body: unknown): Promise<SecretsReply> => {
    const request = parseSecretsBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    const entered = await boardFor({ store, roles }, userId, request.boardId);
    if (!entered || (entered.role === 'player' && request.viewer !== 'party')) {
      return { ok: false, error: 'board_not_found' };
    }
    const { board, role } = entered;
    const { viewer } = request;
    if (!(await canBeSeenAs({ roles, seats }, board.campaignId, request.viewer))) {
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
