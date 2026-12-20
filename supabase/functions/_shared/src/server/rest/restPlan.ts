// Generated from src/server/rest/restPlan.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { type BoardToken, isShownToPlayers, shownFace } from '../../domain/board/BoardToken.ts';
import { statusOf } from '../../domain/board/vitalStatus.ts';
import type { VitalStatus } from '../../domain/mechanics/CombatPolicy.ts';
import type { LongRestKind, RestPolicy, Sleeper } from '../../domain/mechanics/RestPolicy.ts';
import type { TokenChange } from '../combat/ports.ts';
import type {
  BoardWrite,
  RestBoard,
  RestedLine,
  RestSheet,
  SheetWrite,
  SpentHitDice,
} from './ports.ts';

/** A token of a character, and the board it is on. */
export type Placed = { boardId: string; token: BoardToken };

type Seen = {
  characterId: string;
  /** What the game master calls the character: the label of its token. */
  name: string;
  /** Its tokens that are not copies, in the order of the boards. */
  placed: readonly Placed[];
};

/** A character of the table whose sheet is read: what it says and what the rules look at. */
export type Readable = Seen & { sheet: RestSheet; sleeper: Sleeper; kind: LongRestKind };

/** A character of the table whose sheet cannot be read, so nothing can be done for it. */
export type Unreadable = Seen & { sheet: null; sleeper: null; kind: 'unreadable' };

export type Member = Readable | Unreadable;

/** A member that rests, and how it ends the rest. */
export type Rested = { member: Readable; after: Sleeper };

/**
 * How a character stands when its tokens disagree about it, as each keeps its own death saves: by the most
 * serious of them. A character is never `down`, which is how a creature with no death saves stands at 0.
 */
const worst = (statuses: readonly VitalStatus[]): VitalStatus =>
  (['dead', 'dying', 'stable'] as const).find((status) => statuses.includes(status)) ?? 'up';

/** The longest name a line of the record holds. */
const MAX_NAME = 80;

const clip = (name: string): string => Array.from(name).slice(0, MAX_NAME).join('');

/**
 * The characters of the table: those with a token, not a copy, on some board of it, one member for each however
 * many boards they are on, by the order of their ids. A character with no token is not at the table, and neither
 * eats nor rests.
 */
export function membersOf(
  policy: RestPolicy,
  boards: readonly RestBoard[],
  sheets: ReadonlyMap<string, RestSheet>,
  spent: ReadonlyMap<string, SpentHitDice>,
): Member[] {
  return [...placedByCharacter(boards)].map(([characterId, placed]): Member => {
    const sheet = sheets.get(characterId);
    const name = (placed[0] as Placed).token.label;
    if (!sheet)
      return { characterId, name, placed, sheet: null, sleeper: null, kind: 'unreadable' };
    const status = worst(
      placed.map(({ token }) => statusOf({ ...token, hpCurrent: sheet.hitPoints })),
    );
    const sleeper: Sleeper = {
      status,
      hitPoints: sheet.hitPoints,
      maxHitPoints: sheet.maxHitPoints,
      temporaryHitPoints: sheet.temporaryHitPoints,
      exhaustion: Math.max(...placed.map(({ token }) => token.exhaustion)),
      spentHitDice: spent.get(characterId) ?? {},
    };
    return { characterId, name, placed, sheet, sleeper, kind: policy.longRestKind(status) };
  });
}

function placedByCharacter(boards: readonly RestBoard[]): Map<string, Placed[]> {
  const byCharacter = new Map<string, Placed[]>();
  for (const board of boards) {
    for (const token of board.tokens) {
      if (token.characterId === null || token.copyOf !== null) continue;
      const placed = byCharacter.get(token.characterId) ?? [];
      placed.push({ boardId: board.id, token });
      byCharacter.set(token.characterId, placed);
    }
  }
  return byCharacter;
}

/** The ids of the characters that are at the table, as `membersOf` counts them. */
export const charactersOn = (boards: readonly RestBoard[]): string[] => [
  ...placedByCharacter(boards).keys(),
];

/** Whether a member is one the rest can be given to or must wait for: not one that is dead or cannot be read. */
export const takesPart = (member: Member): member is Readable =>
  member.kind !== 'out' && member.kind !== 'unreadable';

/**
 * Who rests: the members asked for, or all of those that can when none are. Null when somebody asked for is not at
 * the table, is dead or cannot be read.
 */
export function restersOf(
  members: readonly Member[],
  ids: readonly string[] | null,
): Readable[] | null {
  if (ids === null) return members.filter(takesPart);
  const asked = ids.map((id) => members.find((member) => member.characterId === id));
  return asked.every((member) => member !== undefined && takesPart(member))
    ? (asked as Readable[])
    : null;
}

/** The members that stand in the way of the rest: those that are dying and have to be seen to first. */
export const blockers = (members: readonly Member[]): Member[] =>
  members.filter((member) => member.kind === 'refused');

const sameDice = (a: SpentHitDice, b: SpentHitDice): boolean => {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => a[key] === b[key]);
};

/** The changes to the tokens of each board, the sheets and what is spent that a rest makes. */
export function writesOf(
  boards: readonly RestBoard[],
  rested: readonly Rested[],
): {
  boards: BoardWrite[];
  sheets: SheetWrite[];
  wear: { characterId: string; spentHitDice: SpentHitDice }[];
} {
  const tokens = new Map<string, TokenChange[]>(boards.map(({ id }) => [id, []]));
  for (const { member, after } of rested) {
    for (const { boardId, token } of member.placed) {
      const change: TokenChange = {
        id: token.id,
        ...(token.exhaustion === after.exhaustion ? {} : { exhaustion: after.exhaustion }),
        ...(member.kind === 'wakes'
          ? {
              deathSuccesses: 0,
              deathFailures: 0,
              stable: false,
              conditions: token.conditions.filter((id) => id !== 'unconscious'),
            }
          : {}),
      };
      if (Object.keys(change).length > 1) (tokens.get(boardId) as TokenChange[]).push(change);
    }
  }
  return {
    boards: boards.map(({ id, version }) => ({
      id,
      version,
      tokens: tokens.get(id) as TokenChange[],
    })),
    sheets: rested.map(({ member, after }) => ({
      characterId: member.characterId,
      updatedAt: member.sheet.updatedAt,
      ...(after.hitPoints === member.sleeper.hitPoints ? {} : { current: after.hitPoints }),
      ...(after.temporaryHitPoints === member.sleeper.temporaryHitPoints
        ? {}
        : { temporary: after.temporaryHitPoints }),
    })),
    wear: rested
      .filter(({ member, after }) => !sameDice(member.sleeper.spentHitDice, after.spentHitDice))
      .map(({ member, after }) => ({
        characterId: member.characterId,
        spentHitDice: after.spentHitDice,
      })),
  };
}

/** What the group is told of who rested: only those it is shown, by the name it knows them by. */
export function restedLines(rested: readonly Rested[]): RestedLine[] {
  return rested.flatMap(({ member, after }): RestedLine[] => {
    const shown = member.placed.find(({ token }) => isShownToPlayers(token));
    if (!shown) return [];
    const gained = after.hitPoints - member.sleeper.hitPoints;
    return [
      {
        name: clip(shownFace(shown.token).label),
        ...(gained > 0 ? { hp: gained } : {}),
        ...(after.exhaustion === member.sleeper.exhaustion
          ? {}
          : { exhaustion: { from: member.sleeper.exhaustion, to: after.exhaustion } }),
        ...(member.kind === 'wakes' ? { wakes: true as const } : {}),
      },
    ];
  });
}
