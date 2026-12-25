import { describe, expect, test } from 'vitest';
import type { Resources } from '../../../src/application/combat/CombatGateway';
import { resourcesOf } from '../../../src/application/combat/resourcesOf';
import { entry } from '../../fakes/fakeCombatGateway';

const fresh: Resources = {
  movementFeet: 30,
  movementLeftFeet: 30,
  action: true,
  bonus: true,
  reaction: true,
  holdReaction: false,
  threats: [],
  attacksLeft: 1,
  features: [],
};
const spent: Resources = {
  ...fresh,
  movementLeftFeet: 0,
  action: false,
  attacksLeft: 0,
  features: [],
};

describe('what a creature of a slot has left', () => {
  test('is what the slot says when the server does not tell the creatures apart', () => {
    const slot = entry({ tokenIds: ['a', 'b'], resources: spent });
    expect(resourcesOf(slot, 'a')).toBe(spent);
    expect(resourcesOf(slot, 'b')).toBe(spent);
  });

  test('is its own when the server tells them, whatever the first has spent', () => {
    const slot = entry({
      tokenIds: ['a', 'b'],
      resources: spent,
      creatures: [
        { tokenId: 'a', resources: spent },
        { tokenId: 'b', resources: fresh },
      ],
    });
    expect(resourcesOf(slot, 'a')).toBe(spent);
    expect(resourcesOf(slot, 'b')).toBe(fresh);
  });

  test('is nothing when the viewer is not told, listed creatures or not', () => {
    expect(resourcesOf(entry({ resources: null }), 'a')).toBeNull();
    const listed = entry({ resources: null, creatures: [{ tokenId: 'a', resources: fresh }] });
    expect(resourcesOf(listed, 'a')).toBeNull();
  });
});
