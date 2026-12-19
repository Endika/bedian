import { describe, expect, test } from 'vitest';
import { parseActBody } from '../../../src/server/combat/actBody';

const CAMPAIGN = 'c0000000-0000-4000-8000-000000000001';
const KEY = 'e0000000-0000-4000-8000-000000000001';
const TOKEN = 'a0000000-0000-4000-8000-000000000001';
const TARGET = 'A0000000-0000-4000-8000-000000000002';

const body = (act: unknown, over: object = {}) => ({
  campaignId: CAMPAIGN,
  requestKey: KEY,
  tokenId: TOKEN,
  act,
  ...over,
});
const attack = (source: unknown, extra: object = {}) => ({
  kind: 'attack',
  targetId: TARGET,
  source,
  ...extra,
});
const CUSTOM = { bonus: 5, damage: '2d6+3', damageTypeId: 'fire', range: 'ranged' };

describe('the body of an act request', () => {
  test('reads an attack with a weapon, an entry or a custom one, in the action unless told', () => {
    expect(parseActBody(body(attack({ weaponId: 'longsword' })))).toStrictEqual({
      campaignId: CAMPAIGN,
      requestKey: KEY,
      tokenId: TOKEN,
      act: {
        kind: 'attack',
        targetId: TARGET.toLowerCase(),
        source: { weaponId: 'longsword' },
        economy: 'action',
      },
    });
    expect(parseActBody(body(attack({ entry: 'Mordisco' })))?.act).toMatchObject({
      source: { entry: 'Mordisco' },
    });
    expect(parseActBody(body(attack({ custom: CUSTOM })))?.act).toMatchObject({
      source: { custom: CUSTOM },
    });
  });

  test.each(['action', 'bonus', 'reaction'])('reads the economy %s', (economy) => {
    expect(parseActBody(body(attack({ entry: 'x' }, { economy })))?.act).toMatchObject({ economy });
  });

  test('lowercases the ids', () => {
    const read = parseActBody(
      body(attack({ entry: 'x' }), {
        campaignId: CAMPAIGN.toUpperCase(),
        tokenId: TOKEN.toUpperCase(),
      }),
    );
    expect(read).toMatchObject({ campaignId: CAMPAIGN, tokenId: TOKEN });
  });

  test.each([
    ['not an object', 'x'],
    ['no act', body(undefined)],
    ['an act that is not an object', body('attack')],
    ['an unknown kind', body({ kind: 'swing', targetId: TARGET, source: { entry: 'x' } })],
    ['a bad campaign', body(attack({ entry: 'x' }), { campaignId: 'nope' })],
    ['a bad key', body(attack({ entry: 'x' }), { requestKey: 'nope' })],
    ['a bad token', body(attack({ entry: 'x' }), { tokenId: 'nope' })],
    ['a bad target', body(attack({ entry: 'x' }, { targetId: 'nope' }))],
    ['no source', body(attack(undefined))],
    ['a source with two ways', body(attack({ entry: 'x', weaponId: 'y' }))],
    ['an empty source', body(attack({}))],
    ['an empty entry', body(attack({ entry: '' }))],
    ['an entry that is not text', body(attack({ entry: 3 }))],
    ['an entry that is too long', body(attack({ entry: 'x'.repeat(81) }))],
    ['a weapon that is not a slug', body(attack({ weaponId: 'Long Sword' }))],
    ['a weapon that is too long', body(attack({ weaponId: 'a'.repeat(61) }))],
    ['a custom that is not an object', body(attack({ custom: 'x' }))],
    ['an unknown economy', body(attack({ entry: 'x' }, { economy: 'free' }))],
    ['a bonus that is not whole', body(attack({ custom: { ...CUSTOM, bonus: 1.5 } }))],
    ['a bonus that is huge', body(attack({ custom: { ...CUSTOM, bonus: 101 } }))],
    ['damage that is not dice', body(attack({ custom: { ...CUSTOM, damage: 'lots' } }))],
    ['damage that compares', body(attack({ custom: { ...CUSTOM, damage: '2d6>=3' } }))],
    ['damage that keeps', body(attack({ custom: { ...CUSTOM, damage: '2d6kh1' } }))],
    ['damage with hit faces', body(attack({ custom: { ...CUSTOM, damage: '1d6[6-5]' } }))],
    ['damage that is a number in text form', body(attack({ custom: { ...CUSTOM, damage: 5 } }))],
    ['damage that is empty', body(attack({ custom: { ...CUSTOM, damage: '' } }))],
    [
      'damage that is too long',
      body(attack({ custom: { ...CUSTOM, damage: `1d6${'+1'.repeat(30)}` } })),
    ],
    [
      'a damage type that is not a slug',
      body(attack({ custom: { ...CUSTOM, damageTypeId: 'Fire!' } })),
    ],
    ['a range that is neither', body(attack({ custom: { ...CUSTOM, range: 'both' } }))],
  ])('refuses %s', (_name, input) => {
    expect(parseActBody(input)).toBeNull();
  });

  test('accepts damage that is a number or plain dice with modifiers', () => {
    for (const damage of ['1', '12', '1d8', '1d8+2', '2d6-1', '1d6+1d4+2']) {
      expect(parseActBody(body(attack({ custom: { ...CUSTOM, damage } })))).not.toBeNull();
    }
  });
});
