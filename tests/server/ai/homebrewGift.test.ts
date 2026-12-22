import { expect, test } from 'vitest';
import { homebrewOfCall } from '../../../src/application/ai/homebrewCall';
import type { HomebrewItem } from '../../../src/domain/character/Homebrew';
import { srdHomebrew } from '../../../src/domain/mechanics/srd/srdHomebrew';
import {
  createHomebrewGift,
  type GiftRecipient,
  type GiftStore,
} from '../../../src/server/ai/homebrewGift';
import { full as srdProfile } from '../../application/ai/contextFixtures';

const KAELA: GiftRecipient = {
  name: 'Kaela',
  level: 3,
  profileId: 'srd-5.2',
  campaignTitle: 'La mina',
};
const context = { userId: 'gm', campaignId: 'c1', boardId: 'b1' };
const ARGS = {
  characterId: 'k1',
  name: 'Colmillo',
  baseItemId: 'scimitar',
  attackBonus: 1,
  purpose: 'La forjó Brom.',
};
const callOf = (args = ARGS) => ({ id: 'call', name: 'give_homebrew', args });

function setup(
  recipient: GiftRecipient | null = KAELA,
  answer: 'given' | 'too_many_gifts' = 'given',
) {
  const given: [string, string, HomebrewItem][] = [];
  const gifts: GiftStore = {
    recipient: async (campaignId, characterId) =>
      campaignId === 'c1' && characterId === 'k1' ? recipient : null,
    give: async (...gift) => {
      given.push(gift);
      return answer;
    },
  };
  const run = createHomebrewGift({
    readCall: homebrewOfCall,
    gifts,
    profiles: { load: async (id) => (id === 'no-rules' ? null : srdProfile) },
    homebrewFor: (id) => (id === 'no-policy' ? null : srdHomebrew),
    clock: { now: () => new Date('2026-12-22T10:30:00Z') },
  });
  return { give: (args = ARGS) => run(context, callOf(args), 'h1'), given };
}

test('leaves the item for the character, as made at that table', async () => {
  const { give, given } = setup();
  expect(await give()).toStrictEqual({
    id: 'call',
    name: 'give_homebrew',
    ok: true,
    data: { item: 'Colmillo', character: 'Kaela' },
  });
  expect(given).toStrictEqual([
    [
      'c1',
      'k1',
      expect.objectContaining({
        id: 'h1',
        name: 'Colmillo',
        madeOn: '2026-12-22',
        origin: { kind: 'campaign', campaignId: 'c1', campaignName: 'La mina' },
      }),
    ],
  ]);
});

test('is refused with the reason when the item is too much for its level', async () => {
  const { give, given } = setup();
  expect(await give({ ...ARGS, attackBonus: 3 })).toMatchObject({
    ok: false,
    code: 'breaks_the_rules',
    detail: expect.stringContaining('level 3'),
  });
  expect(given).toStrictEqual([]);
});

test.each([
  ['a character that does not play there', null, 'character_not_found'],
  ['rules this server does not have', { ...KAELA, profileId: 'no-rules' }, 'unavailable'],
  ['a profile with nothing to weigh it', { ...KAELA, profileId: 'no-policy' }, 'unavailable'],
])('gives nothing to %s', async (_, recipient, code) => {
  const { give, given } = setup(recipient);
  expect(await give()).toMatchObject({ ok: false, code });
  expect(given).toStrictEqual([]);
});

test('says when the character has too many to take', async () => {
  expect(await setup(KAELA, 'too_many_gifts').give()).toMatchObject({
    ok: false,
    code: 'too_many_gifts',
  });
});
