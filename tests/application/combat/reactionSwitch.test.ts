import { describe, expect, test } from 'vitest';
import type { Resources } from '../../../src/application/combat/CombatGateway';
import { reactionSwitches, switchFor } from '../../../src/application/combat/reactionSwitch';
import { combatView, entry } from '../../fakes/fakeCombatGateway';
import { boardToken } from '../../server/board/boardFixtures';

const resources = (holdReaction: boolean): Resources => ({
  movementFeet: 30,
  movementLeftFeet: 30,
  action: true,
  bonus: true,
  reaction: true,
  holdReaction,
  threats: [],
  attacksLeft: 1,
  features: [],
});

const aria = boardToken({ id: 'a', label: 'Aria' });
const bran = boardToken({ id: 'b', label: 'Bran' });
const goblin = boardToken({ id: 'g', label: 'Goblin', side: 'foe' });
const tokens = [aria, bran, goblin];

const view = combatView([
  entry({ position: 1, tokenIds: ['a'], mine: true, resources: resources(true) }),
  entry({ position: 2, tokenIds: ['b'], mine: false, resources: resources(false) }),
  entry({
    position: 3,
    tokenIds: ['g', 'x'],
    mine: false,
    resources: resources(false),
    creatures: [{ tokenId: 'g', resources: resources(true) }],
  }),
  entry({ position: 4, tokenIds: ['b'], mine: true }),
]);

describe('the reactions a person may keep', () => {
  test('are those of the creatures they control, in turn or not, with whether each is kept', () => {
    expect(reactionSwitches(view, { tokens, isGm: false })).toStrictEqual([
      { tokenId: 'a', name: 'Aria', held: true },
    ]);
  });

  test('are every creature the game master is told of, but not a creature the board does not show or the server does not list', () => {
    expect(reactionSwitches(view, { tokens, isGm: true })).toStrictEqual([
      { tokenId: 'a', name: 'Aria', held: true },
      { tokenId: 'b', name: 'Bran', held: false },
      { tokenId: 'g', name: 'Goblin', held: true },
    ]);
  });

  test('are none without a combat', () => {
    expect(reactionSwitches(null, { tokens, isGm: true })).toStrictEqual([]);
  });
});

describe('the switch of the bar', () => {
  const all = reactionSwitches(view, { tokens, isGm: true });

  test('is the one of the selected creature when it is among them, else the first, else none', () => {
    expect(switchFor(all, 'g', 'b')?.name).toBe('Goblin');
    expect(switchFor(all, 'zzz', 'b')?.name).toBe('Bran');
    expect(switchFor(all, null, 'b')?.name).toBe('Bran');
    expect(switchFor(all, null, 'zzz')?.name).toBe('Aria');
    expect(switchFor(all, null, null)?.name).toBe('Aria');
    expect(switchFor([], 'g', 'b')).toBeNull();
  });
});
