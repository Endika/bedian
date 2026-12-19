import { describe, expect, test } from 'vitest';
import type { TurnAllowance } from '../../../src/domain/mechanics/CombatPolicy';
import { leftOf, spentOn, spentWhole } from '../../../src/server/combat/economy';
import type { CombatantRow } from '../../../src/server/combat/ports';

const row = (over: Partial<CombatantRow> = {}): CombatantRow => ({
  tokenId: 't',
  position: 1,
  initiative: 10,
  initiativeBonus: 0,
  surprised: false,
  controller: 'player',
  seatId: null,
  movedFeet: 0,
  dashes: 0,
  actionUsed: false,
  bonusUsed: false,
  attacksMade: 0,
  disengaged: false,
  dodging: false,
  reactionUsed: false,
  ...over,
});

const allowance = (over: Partial<TurnAllowance> = {}): TurnAllowance => ({
  movementFeet: 30,
  dashFeet: 30,
  standUpFeet: 0,
  attacksPerAction: 2,
  canAct: true,
  canReact: true,
  ...over,
});

describe('what is left of a turn to attack with', () => {
  test('the action is free until it is spent, and a first attack spends it', () => {
    expect(leftOf('action', row(), allowance())).toBe('ok');
    expect(leftOf('action', row({ actionUsed: true }), allowance())).toBe('nothing_left');
  });

  test('a creature goes on attacking until it has made the attacks of the action', () => {
    const begun = { actionUsed: true, attacksMade: 1 };
    expect(leftOf('action', row(begun), allowance())).toBe('ok');
    expect(leftOf('action', row({ ...begun, attacksMade: 2 }), allowance())).toBe('nothing_left');
    expect(leftOf('action', row(begun), allowance({ attacksPerAction: 1 }))).toBe('nothing_left');
  });

  test('anything but an attack takes the whole action, even after the first attack', () => {
    expect(leftOf('action', row(), allowance(), true)).toBe('ok');
    expect(leftOf('action', row({ actionUsed: true, attacksMade: 1 }), allowance(), true)).toBe(
      'nothing_left',
    );
    expect(leftOf('action', row({ actionUsed: true }), allowance(), true)).toBe('nothing_left');
  });

  test('the bonus action and the reaction are one each', () => {
    expect(leftOf('bonus', row(), allowance())).toBe('ok');
    expect(leftOf('bonus', row({ bonusUsed: true }), allowance())).toBe('nothing_left');
    expect(leftOf('reaction', row(), allowance())).toBe('ok');
    expect(leftOf('reaction', row({ reactionUsed: true }), allowance())).toBe('nothing_left');
  });

  test('spending one leaves the others', () => {
    const spent = row({ actionUsed: true, attacksMade: 2, bonusUsed: true });
    expect(leftOf('reaction', spent, allowance())).toBe('ok');
    expect(leftOf('bonus', row({ reactionUsed: true }), allowance())).toBe('ok');
    expect(leftOf('action', row({ bonusUsed: true, reactionUsed: true }), allowance())).toBe('ok');
  });

  test('a creature that cannot act has neither action nor bonus action', () => {
    const cannot = allowance({ canAct: false, attacksPerAction: 0 });
    expect(leftOf('action', row(), cannot)).toBe('cannot_act');
    expect(leftOf('bonus', row(), cannot)).toBe('cannot_act');
    expect(leftOf('reaction', row(), cannot)).toBe('ok');
  });

  test('a creature that cannot react has no reaction', () => {
    expect(leftOf('reaction', row(), allowance({ canReact: false }))).toBe('cannot_act');
    expect(leftOf('action', row(), allowance({ canReact: false }))).toBe('ok');
  });
});

describe('what an attack spends', () => {
  test('is the action and an attack, the bonus action, or the reaction', () => {
    expect(spentOn('action', 't')).toStrictEqual({
      tokenId: 't',
      attacksMade: 1,
      actionUsed: true,
    });
    expect(spentOn('bonus', 't')).toStrictEqual({ tokenId: 't', bonusUsed: true });
    expect(spentOn('reaction', 't')).toStrictEqual({ tokenId: 't', reactionUsed: true });
  });
});

describe('what the whole of an action takes', () => {
  test('is the action, the bonus action or the reaction, and no attack', () => {
    expect(spentWhole('action', 't')).toStrictEqual({ tokenId: 't', actionUsed: true });
    expect(spentWhole('bonus', 't')).toStrictEqual({ tokenId: 't', bonusUsed: true });
    expect(spentWhole('reaction', 't')).toStrictEqual({ tokenId: 't', reactionUsed: true });
  });
});
