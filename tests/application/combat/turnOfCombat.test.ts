import { describe, expect, test } from 'vitest';
import { inTurnIds, turnMovement } from '../../../src/application/combat/turnOfCombat';
import { combatView, entry } from '../../fakes/fakeCombatGateway';

const resources = {
  movementFeet: 30,
  movementLeftFeet: 20,
  action: true,
  bonus: true,
  reaction: true,
  holdReaction: false,
  threats: [],
  attacksLeft: 1,
};

const fight = combatView([
  entry({ position: 1, tokenIds: ['a'] }),
  entry({ position: 2, current: true, tokenIds: ['b', 'c'], resources }),
]);

describe('the creatures in turn', () => {
  test('are those of the slot that has the turn', () => {
    expect(inTurnIds(fight)).toStrictEqual(['b', 'c']);
  });

  test('are none without a combat or a turn', () => {
    expect(inTurnIds(null)).toStrictEqual([]);
    expect(inTurnIds(combatView([entry({ tokenIds: ['a'] })]))).toStrictEqual([]);
  });
});

describe('the movement of the turn', () => {
  test('is that of each creature of a slot when the server tells them apart', () => {
    const pack = combatView([
      entry({
        current: true,
        tokenIds: ['b', 'c'],
        resources: { ...resources, movementLeftFeet: 0 },
        creatures: [
          { tokenId: 'b', resources: { ...resources, movementLeftFeet: 0 } },
          { tokenId: 'c', resources: { ...resources, movementLeftFeet: 25 } },
        ],
      }),
    ]);
    expect(turnMovement(pack, 'b')).toStrictEqual({ leftFeet: 0, threats: [] });
    expect(turnMovement(pack, 'c')).toStrictEqual({ leftFeet: 25, threats: [] });
  });

  test('is what is left to a creature in turn', () => {
    expect(turnMovement(fight, 'c')).toStrictEqual({ leftFeet: 20, threats: [] });
  });

  test('is none for a creature that is not in turn', () => {
    expect(turnMovement(fight, 'a')).toBeNull();
  });

  test('is none when the viewer is not told what is left', () => {
    const bare = combatView([entry({ current: true, tokenIds: ['b'] })]);
    expect(turnMovement(bare, 'b')).toBeNull();
  });

  test('is none without a combat or a turn', () => {
    expect(turnMovement(null, 'b')).toBeNull();
    expect(turnMovement(combatView([entry({ tokenIds: ['b'], resources })]), 'b')).toBeNull();
  });
});
