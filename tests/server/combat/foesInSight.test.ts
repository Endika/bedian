import { describe, expect, test } from 'vitest';
import type { BoardToken } from '../../../src/domain/board/BoardToken';
import { foesInSight } from '../../../src/server/combat/foesInSight';
import { boardToken } from '../board/boardFixtures';
import { ARIA, CAMPAIGN, GOB1, GOB2, ORC, world } from './world';

const foe = (over: Partial<BoardToken> = {}) =>
  boardToken({
    id: 'orc',
    side: 'foe',
    ownerId: null,
    hpCurrent: 5,
    hpMax: 5,
    visibleToParty: true,
    ...over,
  });

describe('the foes in sight of the party', () => {
  test('are the ones on their feet that nobody named', () => {
    expect(foesInSight([foe(), foe({ id: 'wolf' })], ['wolf'])).toStrictEqual(['orc']);
  });

  test.each<[string, Partial<BoardToken>]>([
    ['somebody of the party', { side: 'party' }],
    ['a creature of no side', { side: 'neutral' }],
    ['a foe out of sight', { visibleToParty: false }],
    ['a foe that hides', { hidden: true }],
    ['a copy', { copyOf: 'wolf' }],
    ['a foe that is down', { hpCurrent: 0 }],
    ...[
      'grappled',
      'incapacitated',
      'paralyzed',
      'petrified',
      'restrained',
      'stunned',
      'unconscious',
    ].map((id): [string, Partial<BoardToken>] => [`a foe that is ${id}`, { conditions: [id] }]),
  ])('leave out %s', (_, over) => {
    expect(foesInSight([foe(over)], [])).toStrictEqual([]);
  });

  test('keep one that is only on the ground', () => {
    expect(foesInSight([foe({ conditions: ['prone'] })], [])).toStrictEqual(['orc']);
  });
});

test('a combat of the AI takes in the foes in sight that it left out, and says which', async () => {
  const w = world({ naturals: [5, 18, 10] });
  const reply = await w.ai.start(CAMPAIGN, 'step-1:1:0', { tokenIds: [ARIA, GOB1] });
  expect(reply).toMatchObject({ ok: true, alsoIn: [GOB2, ORC] });
  expect(w.combats.combat?.combatants.map(({ tokenId }) => tokenId).sort()).toStrictEqual([
    ARIA,
    GOB1,
    GOB2,
    ORC,
  ]);
});

test('a combat of the AI that names every foe in sight says nothing of others', async () => {
  const w = world({ naturals: [5, 18, 10] });
  const reply = await w.ai.start(CAMPAIGN, 'step-1:1:0', { tokenIds: [ARIA, GOB1, GOB2, ORC] });
  expect(reply).toStrictEqual({ ok: true, combatId: w.combats.combat?.id });
});

test('a combat of the AI needs a board that is still there', async () => {
  const w = world();
  w.combats.campaign.activeBoardId = 'gone';
  const reply = await w.ai.start(CAMPAIGN, 'step-1:1:0', { tokenIds: [ARIA, GOB1] });
  expect(reply).toStrictEqual({ ok: false, error: 'board_not_found' });
});

test('a combat of the AI leaves out whoever it names that has fallen, and says which', async () => {
  const w = world({ naturals: [5, 18, 10] });
  w.token(GOB1).hpCurrent = 0;
  const named = { tokenIds: [ARIA, GOB1, ORC], surprised: [GOB1, ORC] };
  const reply = await w.ai.start(CAMPAIGN, 'step-1:1:0', named);
  expect(reply).toMatchObject({ ok: true, alsoIn: [GOB2], fallen: [GOB1] });
  const fighting = w.combats.combat?.combatants.map(({ tokenId }) => tokenId);
  expect(fighting?.sort()).toStrictEqual([ARIA, GOB2, ORC].sort());
});

test('a combat of the AI with nobody fallen says nothing of it', async () => {
  const w = world({ naturals: [5, 18, 10] });
  const reply = await w.ai.start(CAMPAIGN, 'step-1:1:0', { tokenIds: [ARIA, GOB1] });
  expect(reply).not.toHaveProperty('fallen');
});
