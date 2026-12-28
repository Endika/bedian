import { describe, expect, test } from 'vitest';
import type { BoardToken } from '../../../src/domain/board/BoardToken';
import type { CombatantRow, StoredCombat } from '../../../src/server/combat/ports';
import {
  acts,
  currentSlot,
  hasDying,
  hasNothingToPlay,
  hasStandingFoe,
  nextStop,
  playersAreDown,
  slotsOf,
} from '../../../src/server/combat/turnOrder';
import { board, boardToken } from '../board/boardFixtures';

const T = (n: number) => `a0000000-0000-4000-8000-0000000000${String(n).padStart(2, '0')}`;

const row = (n: number, position: number): CombatantRow => ({
  tokenId: T(n),
  position,
  initiative: 10,
  initiativeBonus: 0,
  surprised: false,
  controller: 'gm',
  seatId: null,
  movedFeet: 0,
  dashes: 0,
  actionUsed: false,
  bonusUsed: false,
  attacksMade: 0,
  disengaged: false,
  dodging: false,
  reactionUsed: false,
  surged: false,
  marks: [],
  aftermath: [],
  holdReaction: false,
  fellRound: null,
});

const hero = (n: number, hp = 5) =>
  boardToken({ id: T(n), characterId: `c${n}`, hpCurrent: hp, hpMax: 5, label: `H${n}` });
const foe = (n: number, hp = 5) =>
  boardToken({ id: T(n), side: 'foe', characterId: null, hpCurrent: hp, hpMax: 5, label: `F${n}` });

const combat = (rows: CombatantRow[], round = 1, position = 1): StoredCombat => ({
  id: 'c',
  campaignId: 'camp',
  boardId: 'b',
  round,
  position,
  version: 1,
  combatants: rows,
});

describe('the slots of an order', () => {
  test('come from the first, each with its creatures by id, and leave out the ones that are gone', () => {
    const slots = slotsOf(
      combat([row(3, 2), row(2, 1), row(1, 2), row(9, 3), row(4, 1)]),
      board({ tokens: [foe(1), hero(2), foe(3), foe(4)] }),
    );
    expect(
      slots.map(({ position, tokens }) => [position, tokens.map(({ id }) => id)]),
    ).toStrictEqual([
      [1, [T(2), T(4)]],
      [2, [T(1), T(3)]],
    ]);
    expect(slots[0]?.members.map(({ row: one, token }) => [one.tokenId, token.id])).toStrictEqual([
      [T(2), T(2)],
      [T(4), T(4)],
    ]);
  });

  test('has a slot to stand on even when all of it has left', () => {
    expect(
      currentSlot(combat([row(1, 1), row(2, 2)], 1, 2), board({ tokens: [foe(1)] })),
    ).toStrictEqual({
      position: 2,
      members: [],
      tokens: [],
    });
    expect(currentSlot(combat([row(1, 1)]), board({ tokens: [foe(1)] })).tokens).toHaveLength(1);
  });
});

describe('what a slot does', () => {
  const slotOf = (...tokens: ReturnType<typeof hero>[]) =>
    slotsOf(
      combat(tokens.map((token, n) => row(Number(token.id.slice(-2)), 1 + n * 0))),
      board({ tokens }),
    )[0];

  test('acts if any of its creatures is up', () => {
    expect(acts(slotOf(foe(1, 0), foe(2, 3)) as never)).toBe(true);
    expect(acts(slotOf(foe(1, 0), foe(2, 0)) as never)).toBe(false);
    expect(acts(slotOf(hero(1, 0)) as never)).toBe(false);
  });

  test('has a dying one when a character in it rolls death saves', () => {
    expect(hasDying(slotOf(hero(1, 0)) as never)).toBe(true);
    expect(hasDying(slotOf(hero(1, 0), foe(2, 0)) as never)).toBe(true);
    expect(hasDying(slotOf(hero(1, 2)) as never)).toBe(false);
    expect(hasDying(slotOf(foe(1, 0)) as never)).toBe(false);
  });
});

describe('the foes that stand', () => {
  test('are foes on their feet, and nothing else', () => {
    const slotsFor = (tokens: ReturnType<typeof hero>[]) =>
      slotsOf(
        combat(tokens.map((token, n) => row(Number(token.id.slice(-2)), n + 1))),
        board({ tokens }),
      );
    expect(hasStandingFoe(slotsFor([hero(1), foe(2)]))).toBe(true);
    expect(hasStandingFoe(slotsFor([hero(1), foe(2, 0)]))).toBe(false);
    expect(
      hasStandingFoe(
        slotsFor([hero(1), boardToken({ id: T(2), side: 'neutral', hpCurrent: 5, hpMax: 5 })]),
      ),
    ).toBe(false);
    expect(hasStandingFoe([])).toBe(false);
    const pair = [foe(1, 0), foe(2)];
    expect(hasStandingFoe(slotsOf(combat([row(1, 1), row(2, 1)]), board({ tokens: pair })))).toBe(
      true,
    );
  });
});

describe('the next turn', () => {
  /** A foe for each number, on its feet if it is positive, fallen if it is 0; a negative one is a character at 0. */
  const slots = (hps: number[]) => {
    const tokens = hps.map((hp, n) => (hp < 0 ? hero(n + 1, 0) : foe(n + 1, hp)));
    return slotsOf(combat(tokens.map((_, n) => row(n + 1, n + 1))), board({ tokens }));
  };
  const at = (found: ReturnType<typeof nextStop>) => found && [found.round, found.slot.position];

  test('is the next slot of the round', () => {
    expect(at(nextStop(slots([5, 5, 5]), 1, 1))).toStrictEqual([1, 2]);
    expect(at(nextStop(slots([5, 5, 5]), 4, 2))).toStrictEqual([4, 3]);
  });

  test('is none when nothing can act', () => {
    expect(nextStop(slots([0, 0]), 1, 1)).toBeUndefined();
    expect(nextStop([], 1, 1)).toBeUndefined();
  });
});

describe('a slot with nothing to play', () => {
  const ally = (over: Partial<BoardToken> = {}) =>
    boardToken({
      id: T(1),
      ownerId: null,
      characterId: null,
      hpCurrent: null,
      hpMax: null,
      ...over,
    });
  const idle = (token: BoardToken, over: Partial<CombatantRow> = {}) =>
    hasNothingToPlay(currentSlot(combat([{ ...row(1, 1), ...over }]), board({ tokens: [token] })));

  test('is an ally of the group with no sheet, no creature and no hit points', () => {
    expect(idle(ally())).toBe(true);
  });

  test('is not one that a person or a companion plays, nor one the rules know something of', () => {
    expect(idle(ally(), { controller: 'player' })).toBe(false);
    expect(idle(ally({ side: 'neutral' }))).toBe(false);
    expect(idle(ally({ characterId: 'c1' }))).toBe(false);
    expect(idle(ally({ monsterId: 'guard' }))).toBe(false);
    expect(idle(ally({ hpCurrent: 4, hpMax: 4 }))).toBe(false);
  });

  test('is not a slot that everybody has left', () => {
    expect(hasNothingToPlay(currentSlot(combat([]), board({ tokens: [] })))).toBe(false);
  });

  test('has only such allies in it', () => {
    const slot = currentSlot(combat([row(1, 1), row(2, 1)]), board({ tokens: [ally(), hero(2)] }));
    expect(hasNothingToPlay(slot)).toBe(false);
  });
});

describe('the players are down', () => {
  const player = (n: number, position: number) => ({
    ...row(n, position),
    controller: 'player' as const,
  });
  const down = (rows: CombatantRow[], tokens: BoardToken[], position = 3) =>
    playersAreDown(combat(rows, 1, position), board({ tokens }));
  const rows = [player(1, 1), player(2, 2), row(3, 3)];

  test('when none of their characters is on its feet, or on the board', () => {
    expect(down(rows, [hero(1, 0), hero(2, 0), foe(3)])).toBe(true);
    expect(down(rows, [hero(1, 0), foe(3)])).toBe(true);
  });

  test('and not while one stands, in the turn of one of them, or where no player fights', () => {
    expect(down(rows, [hero(1, 0), hero(2), foe(3)])).toBe(false);
    expect(down(rows, [hero(1, 0), hero(2, 0), foe(3)], 2)).toBe(false);
    expect(down([row(3, 3)], [foe(3)])).toBe(false);
  });
});
