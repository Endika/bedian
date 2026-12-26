// Generated from src/server/rest/restPlan.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { type BoardToken, isShownToPlayers, shownFace } from '../../domain/board/BoardToken.ts';
import { DEATH_SAVE_LIMIT } from '../../domain/board/tokenConditions.ts';
import { statusOf } from '../../domain/board/vitalStatus.ts';
import type { VitalStatus } from '../../domain/mechanics/CombatPolicy.ts';
import type { LongRestKind, RestPolicy, Sleeper } from '../../domain/mechanics/RestPolicy.ts';
import type { TokenChange } from '../combat/ports.ts';
import { needsLine, type Settled, type Sleepless, sleeplessLine } from './needsPlan.ts';
import type {
  BoardWrite,
  RestBoard,
  RestedLine,
  RestSheet,
  RestWrite,
  SheetWrite,
  ShortRestWrite,
  SpentHitDice,
} from './ports.ts';

export type Placed = { boardId: string; token: BoardToken };

type Seen = {
  characterId: string;
  /** The label of its token. */
  name: string;
  /** Not copies, in board order. */
  placed: readonly Placed[];
};

export type Readable = Seen & { sheet: RestSheet; sleeper: Sleeper; kind: LongRestKind };

export type Unreadable = Seen & { sheet: null; sleeper: null; kind: 'unreadable' };

export type Member = Readable | Unreadable;

/** A night without sleep gets nobody up. */
const gotUp = ({ member, after }: Pick<Rested, 'member' | 'after'>): boolean =>
  member.kind === 'wakes' && after.hitPoints > member.sleeper.hitPoints;

/** `sleeplessNights`: in a row without a long rest. */
export type Rested = {
  member: Readable;
  after: Sleeper;
  day?: Settled;
  sleepless?: Sleepless;
  sleeplessNights?: number;
};

/** Tokens keep their own death saves, so the most serious wins. */
const worst = (statuses: readonly VitalStatus[]): VitalStatus =>
  (['dead', 'dying', 'stable'] as const).find((status) => statuses.includes(status)) ?? 'up';

/** The longest name a record line holds. */
const MAX_NAME = 80;

const clip = (name: string): string => Array.from(name).slice(0, MAX_NAME).join('');

/** A character with no token on a board is not at the table. */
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
      hitDice: policy.hitDicePool(sheet.classDice),
      spentHitDice: spent.get(characterId) ?? {},
      constitutionModifier: sheet.constitutionModifier,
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

export const charactersOn = (boards: readonly RestBoard[]): string[] => [
  ...placedByCharacter(boards).keys(),
];

export const takesPart = (member: Member): member is Readable =>
  member.kind !== 'out' && member.kind !== 'unreadable';

/** Which lets it spend hit dice. */
export const startsShort =
  (policy: RestPolicy) =>
  (member: Member): member is Readable =>
    member.sleeper !== null && policy.shortRestStarts(member.sleeper.status);

/** Null when one asked for cannot rest. */
export function restersOf(
  members: readonly Member[],
  ids: readonly string[] | null,
  takes: (member: Member) => member is Readable,
): Readable[] | null {
  if (ids === null) return members.filter(takes);
  const asked = ids.map((id) => members.find((member) => member.characterId === id));
  return asked.every((member) => member !== undefined && takes(member))
    ? (asked as Readable[])
    : null;
}

/** Dying members, to be seen to first. */
export const blockers = (members: readonly Member[]): Member[] =>
  members.filter((member) => member.kind === 'refused');

const sameDice = (a: SpentHitDice, b: SpentHitDice): boolean => {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => a[key] === b[key]);
};

/** `takes` is what leaves each sheet's equipment; `slept` who had a long rest. */
export function writesOf(
  boards: readonly RestBoard[],
  rested: readonly Rested[],
  takes: ReadonlyMap<string, Readonly<Record<string, number>>>,
  slept: { policy: RestPolicy; ids: readonly string[] },
): {
  boards: BoardWrite[];
  sheets: SheetWrite[];
  wear: RestWrite['wear'][number][];
} {
  const tokens = new Map<string, TokenChange[]>(boards.map(({ id }) => [id, []]));
  for (const { member, after, day, sleepless } of rested) {
    const woke = gotUp({ member, after });
    const rests = slept.ids.includes(member.characterId);
    for (const { boardId, token } of member.placed) {
      const awake = woke ? token.conditions.filter((id) => id !== 'unconscious') : token.conditions;
      const conditions = rests ? slept.policy.conditionsAfterLongRest(awake) : awake;
      const change: TokenChange = {
        id: token.id,
        ...(token.exhaustion === after.exhaustion ? {} : { exhaustion: after.exhaustion }),
        ...(day?.dies || sleepless?.dies
          ? { deathSuccesses: 0, deathFailures: DEATH_SAVE_LIMIT, stable: false }
          : {}),
        ...(woke
          ? {
              deathSuccesses: 0,
              deathFailures: 0,
              stable: false,
            }
          : {}),
        ...(conditions.length === token.conditions.length ? {} : { conditions }),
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
    sheets: rested.map(({ member, after }) => {
      const take = takes.get(member.characterId);
      return {
        characterId: member.characterId,
        updatedAt: member.sheet.updatedAt,
        ...(take === undefined ? {} : { take }),
        ...(after.hitPoints === member.sleeper.hitPoints ? {} : { current: after.hitPoints }),
        ...(after.temporaryHitPoints === member.sleeper.temporaryHitPoints
          ? {}
          : { temporary: after.temporaryHitPoints }),
      };
    }),
    wear: rested.flatMap(({ member, after, day, sleeplessNights }) => {
      const dice = sameDice(member.sleeper.spentHitDice, after.spentHitDice)
        ? {}
        : { spentHitDice: after.spentHitDice };
      const needs = day === undefined ? {} : { needs: day.wear };
      const sleepless = sleeplessNights === undefined ? {} : { sleeplessNights };
      return Object.keys({ ...dice, ...needs, ...sleepless }).length === 0
        ? []
        : [{ characterId: member.characterId, ...dice, ...needs, ...sleepless }];
    }),
  };
}

const shownOf = ({ placed }: Member): Placed | undefined =>
  placed.find(({ token }) => isShownToPlayers(token));

/** Only those the group is shown, by the names it knows. */
export const namedLines = (members: readonly Member[]): RestedLine[] =>
  members.flatMap((member): RestedLine[] => {
    const shown = shownOf(member);
    return shown ? [{ name: clip(shownFace(shown.token).label) }] : [];
  });

/** GM only when the group is shown none of the member's tokens. */
export function spentLine(
  member: Member,
  sides: number,
): { visibility: 'all' | 'gm'; who: RestedLine[] } {
  const shown = shownOf(member);
  return {
    visibility: shown ? 'all' : 'gm',
    who: [{ name: clip(shown ? shownFace(shown.token).label : member.name), die: sides }],
  };
}

/** Members given nothing are left out. */
export const recoveredBy = (members: readonly Readable[]): ShortRestWrite['recovers'] =>
  Object.fromEntries(
    members.map(({ characterId, sheet: { counters } }) => [
      characterId,
      Object.fromEntries(
        counters
          .filter(({ onShortRest }) => onShortRest > 0)
          .map(({ id, onShortRest }) => [id, onShortRest]),
      ),
    ]),
  );

/** Through a token the players are shown. */
export const playedBy = (member: Member, userId: string): boolean =>
  member.placed.some(({ token }) => token.ownerId === userId && isShownToPlayers(token));

export type DiceCount = { sides: number; total: number; left: number };

export const diceOf = (policy: RestPolicy, sleeper: Sleeper): DiceCount[] => {
  const left = policy.hitDiceLeft(sleeper);
  return Object.entries(sleeper.hitDice).map(([sides, total]) => ({
    sides: Number(sides),
    total,
    left: left[sides] ?? 0,
  }));
};

/** The biggest die whose average is no more than what it misses; null for none. */
export function dieToSpend(policy: RestPolicy, sleeper: Sleeper): number | null {
  const missing = sleeper.maxHitPoints - sleeper.hitPoints;
  const sizes = diceOf(policy, sleeper)
    .map(({ sides }) => sides)
    .sort((a, b) => b - a);
  return (
    sizes.find(
      (sides) => policy.hitDieRoll(sleeper, sides) !== null && missing >= (sides + 1) / 2,
    ) ?? null
  );
}

/** Tells apart the dice it spends one after another. */
export const spentCount = ({ spentHitDice }: Sleeper): number =>
  Object.values(spentHitDice).reduce((total, spent) => total + spent, 0);

/** Only those the group is shown; `journey` is more than one night. */
export function restedLines(rested: readonly Rested[], journey: boolean): RestedLine[] {
  return rested.flatMap(({ member, after, day, sleepless }): RestedLine[] => {
    const shown = shownOf(member);
    if (!shown) return [];
    const gained = after.hitPoints - member.sleeper.hitPoints;
    return [
      {
        name: clip(shownFace(shown.token).label),
        ...(gained > 0 ? { hp: gained } : {}),
        ...(after.exhaustion === member.sleeper.exhaustion
          ? {}
          : { exhaustion: { from: member.sleeper.exhaustion, to: after.exhaustion } }),
        ...(!journey && gotUp({ member, after }) ? { wakes: true as const } : {}),
        ...(day === undefined ? {} : needsLine(day, journey)),
        ...(sleepless === undefined ? {} : sleeplessLine(sleepless, journey)),
      },
    ];
  });
}
