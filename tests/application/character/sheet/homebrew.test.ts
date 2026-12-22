import { describe, expect, test } from 'vitest';
import { effectText, homebrewCards } from '../../../../src/application/character/sheet/homebrew';
import type { HomebrewEffect, HomebrewUses } from '../../../../src/domain/character/Homebrew';
import { homebrew } from '../../../domain/character/homebrewFixtures';
import { sharedProfile } from '../../../fakes/fakeProfiles';

const profile = await sharedProfile();
const cardOf = (over: Parameters<typeof homebrew>[0] = {}) =>
  homebrewCards({ homebrew: [homebrew(over)] }, profile)[0];
const charges = (
  left: number,
  maximum: number,
  whenSpent: 'plain' | 'gone' | 'recharge',
): HomebrewUses => ({ kind: 'charges', left, maximum, whenSpent });

test('a character with none has no cards', () => {
  expect(homebrewCards({}, profile)).toEqual([]);
});

test('a card says what the item is, what it does and its story', () => {
  expect(cardOf()).toStrictEqual({
    id: homebrew().id,
    name: 'Cimitarra de escamas',
    baseItemId: 'scimitar',
    baseName: 'Cimitarra',
    casting: null,
    offRules: false,
    standing: null,
    imageAssetId: undefined,
    equipped: true,
    wearable: true,
    effects: ['+1 al ataque y al daño', '+1d6 de daño contra criaturas de tipo dragón'],
    cost: '',
    uses: null,
    canSpend: false,
    canHeal: false,
    canRecover: false,
    story: [
      { label: 'Lo creó Ane', text: 'Viene de partidas anteriores a Bedian.' },
      { label: 'Para qué', text: 'Para vengar al pueblo que quemó el dragón.' },
    ],
  });
});

test('the story names the campaign and the day, and says when the purpose was not written', () => {
  const origin = { kind: 'campaign', campaignId: 'c1', campaignName: 'La cripta' } as const;
  expect(cardOf({ origin, purpose: '' })?.story).toEqual([
    { label: 'Lo creó Ane', text: 'En «La cripta», el 22 de diciembre de 2026.' },
    { label: 'Para qué', text: 'Sin apuntar.' },
  ]);
});

test.each<[HomebrewEffect, string]>([
  [{ kind: 'attack', bonus: -1 }, '−1 al ataque y al daño'],
  [{ kind: 'armor-class', bonus: 2 }, '+2 a la clase de armadura'],
  [
    { kind: 'damage', dice: '1d4', damageTypeId: 'fire', against: null },
    '+1d4 de daño de tipo fuego',
  ],
  [
    {
      kind: 'damage',
      dice: '1d4',
      damageTypeId: null,
      against: { kind: 'words', text: 'goblins' },
    },
    '+1d4 de daño contra goblins',
  ],
  [{ kind: 'healing', dice: '2d4+2' }, 'Cura 2d4+2 puntos de golpe'],
  [{ kind: 'resistance', damageTypeId: 'cold' }, 'Resistencia al daño de tipo frío'],
  [
    { kind: 'advantage', on: { kind: 'ability', abilityId: 'str' } },
    'Ventaja en las pruebas de Fuerza',
  ],
  [
    { kind: 'advantage', on: { kind: 'skill', skillId: 'stealth' } },
    'Ventaja en las pruebas de Sigilo',
  ],
  [
    { kind: 'advantage', on: { kind: 'save', abilityId: 'dex' } },
    'Ventaja en las salvaciones de Destreza',
  ],
  [{ kind: 'words', text: 'Oyes tras las puertas.' }, 'Oyes tras las puertas.'],
])('an effect reads as a person says it: %j', (effect, text) => {
  expect(effectText(effect, profile)).toBe(text);
});

test.each<[HomebrewUses, string | null, boolean, boolean]>([
  [{ kind: 'daily', spent: false }, 'Una vez al día.', true, false],
  [{ kind: 'daily', spent: true }, 'Una vez al día: ya se ha usado hoy.', false, true],
  [
    charges(2, 3, 'plain'),
    'Cargas: 2 de 3. Al gastarse, vuelve a ser un objeto normal.',
    true,
    false,
  ],
  [charges(3, 3, 'recharge'), 'Cargas: 3 de 3. Se puede recargar.', true, false],
  [charges(2, 3, 'recharge'), 'Cargas: 2 de 3. Se puede recargar.', true, true],
  [charges(1, 1, 'gone'), 'Un solo uso. Al gastarse, desaparece.', true, false],
  [charges(0, 1, 'plain'), 'Gastado: ahora es un objeto normal.', false, false],
  [charges(0, 1, 'gone'), 'Gastado: ya no existe, pero queda su historia.', false, false],
  [charges(0, 1, 'recharge'), 'Gastado hasta que se recargue.', false, true],
])('the uses %j are told, spent and recovered', (uses, text, canSpend, canRecover) => {
  expect(cardOf({ uses })).toMatchObject({ uses: text, canSpend, canRecover });
});

test('it heals while it has a use left, and only where it counts', () => {
  const potion = { effects: [{ kind: 'healing', dice: '1d8' }] } as const;
  const heals = (over: Parameters<typeof homebrew>[0], standing: 'counts' | 'plain' = 'counts') =>
    homebrewCards({ homebrew: [homebrew(over)] }, profile, () => standing)[0]?.canHeal;
  expect(heals({ ...potion, uses: charges(1, 1, 'gone') })).toBe(true);
  expect(heals({ ...potion, uses: charges(1, 1, 'gone') }, 'plain')).toBe(false);
  expect(heals({ ...potion, uses: charges(0, 1, 'gone') })).toBe(false);
  expect(heals({ uses: charges(1, 1, 'gone') })).toBe(false);
});

describe('it is worn', () => {
  const wearable = (over: Parameters<typeof homebrew>[0]) => cardOf(over)?.wearable;

  test('when it is made from armor or a weapon', () => {
    expect(wearable({ baseItemId: 'shield', effects: [] })).toBe(true);
    expect(wearable({ effects: [] })).toBe(true);
  });

  test('or when it does something for whom has it on', () => {
    const other = (effect: HomebrewEffect) => wearable({ baseItemId: 'rope', effects: [effect] });
    expect(other({ kind: 'armor-class', bonus: 1 })).toBe(true);
    expect(other({ kind: 'resistance', damageTypeId: 'fire' })).toBe(true);
    expect(other({ kind: 'advantage', on: { kind: 'save', abilityId: 'dex' } })).toBe(true);
    expect(other({ kind: 'healing', dice: '1d4' })).toBe(false);
    expect(wearable({ baseItemId: 'rope', effects: [] })).toBe(false);
  });

  test('never once it has vanished', () => {
    expect(wearable({ uses: charges(0, 1, 'gone') })).toBe(false);
  });
});

test('a spell says how it is cast, and what it is where it does not count', () => {
  const spell = {
    homebrew: [homebrew({ baseItemId: 'fireball', baseKind: 'spell', effects: [] })],
  };
  const cardAt = (standing: 'counts' | 'plain' | 'waiting') =>
    homebrewCards(spell, profile, () => standing)[0];
  expect(cardAt('counts')).toMatchObject({
    baseName: 'Bola de fuego',
    casting: 'Evocación de nivel 3. Se lanza como Bola de fuego: acción, alcance 45 m.',
    standing: null,
    wearable: false,
  });
  expect(cardAt('plain')?.standing).toBe('En esta mesa cuenta como un conjuro normal.');
  expect(cardAt('waiting')?.standing).toBe(
    'Falta el visto bueno del máster: por ahora, en esta mesa cuenta como un conjuro normal.',
  );
});

test('the shield and the spell Shield share an id, and each is what it says', () => {
  const [item, spell] = homebrewCards(
    {
      homebrew: [
        homebrew({ baseItemId: 'shield' }),
        homebrew({ baseItemId: 'shield', baseKind: 'spell' }),
      ],
    },
    profile,
  );
  expect([item?.casting, item?.wearable]).toEqual([null, true]);
  expect([typeof spell?.casting, spell?.wearable]).toEqual(['string', false]);
});
