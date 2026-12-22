import { describe, expect, test } from 'vitest';
import { withEquipped } from '../../../../src/application/character/sheet/edits';
import {
  withHomebrewEquipped,
  withHomebrewRecovered,
  withHomebrewRestored,
  withHomebrewUseSpent,
  withNewHomebrew,
  withoutHomebrew,
} from '../../../../src/application/character/sheet/homebrewEdits';
import type { Character } from '../../../../src/domain/character/Character';
import type { HomebrewUses } from '../../../../src/domain/character/Homebrew';
import { makeCharacter } from '../../../domain/character/characterFixtures';
import { homebrew } from '../../../domain/character/homebrewFixtures';
import { sharedProfile } from '../../../fakes/fakeProfiles';

const profile = await sharedProfile();
const sword = homebrew({ id: 'sword' });
const mail = homebrew({ id: 'mail', baseItemId: 'chain-mail', equipped: false });
const hide = homebrew({ id: 'hide', baseItemId: 'hide-armor' });
const shield = homebrew({ id: 'shield', baseItemId: 'shield' });
const entry = (itemId: string, equipped = true) => ({ itemId, quantity: 1, equipped });

const wornIn = ({ equipment, homebrew: items = [] }: Character) => [
  ...equipment.filter(({ equipped }) => equipped).map(({ itemId }) => itemId),
  ...items.filter(({ equipped }) => equipped).map(({ id }) => id),
];

describe('wearing', () => {
  const dressed = makeCharacter({
    equipment: [entry('plate-armor'), entry('club')],
    homebrew: [sword, mail, hide, shield],
  });

  test('a homebrew armor takes off every other, and nothing else', () => {
    expect(withHomebrewEquipped(dressed, profile, 'mail', true)).toStrictEqual({
      ...dressed,
      equipment: [entry('plate-armor', false), entry('club')],
      homebrew: [sword, { ...mail, equipped: true }, { ...hide, equipped: false }, shield],
    });
  });

  test('taking one off, or wielding a weapon, leaves the rest as they were', () => {
    expect(wornIn(withHomebrewEquipped(dressed, profile, 'hide', false))).toEqual([
      'plate-armor',
      'club',
      'sword',
      'shield',
    ]);
    expect(withHomebrewEquipped(dressed, profile, 'sword', true)).toEqual(dressed);
    expect(withHomebrewEquipped(makeCharacter(), profile, 'sword', true)).toStrictEqual(
      makeCharacter(),
    );
  });

  test('an armor of the rules takes off the homebrew ones, and putting it away does not', () => {
    const character = makeCharacter({
      equipment: [entry('plate-armor', false)],
      homebrew: [sword, hide, shield],
    });
    expect(withEquipped(character, profile, 'plate-armor', true)).toStrictEqual({
      ...character,
      equipment: [entry('plate-armor')],
      homebrew: [sword, { ...hide, equipped: false }, shield],
    });
    expect(withEquipped(character, profile, 'plate-armor', false)).toEqual(character);
  });
});

test.each<[HomebrewUses, HomebrewUses, HomebrewUses]>([
  [{ kind: 'always' }, { kind: 'always' }, { kind: 'always' }],
  [
    { kind: 'daily', spent: false },
    { kind: 'daily', spent: true },
    { kind: 'daily', spent: false },
  ],
  [
    { kind: 'charges', maximum: 3, left: 2, whenSpent: 'recharge' },
    { kind: 'charges', maximum: 3, left: 1, whenSpent: 'recharge' },
    { kind: 'charges', maximum: 3, left: 3, whenSpent: 'recharge' },
  ],
  [
    { kind: 'charges', maximum: 3, left: 0, whenSpent: 'plain' },
    { kind: 'charges', maximum: 3, left: 0, whenSpent: 'plain' },
    { kind: 'charges', maximum: 3, left: 3, whenSpent: 'plain' },
  ],
])('of %j a use is spent and recovered, only in its item', (uses, spent, back) => {
  const character = makeCharacter({ homebrew: [sword, { ...mail, uses }] });
  const used = withHomebrewUseSpent(character, 'mail');
  expect(used.homebrew).toStrictEqual([sword, { ...mail, uses: spent }]);
  expect(withHomebrewRecovered(used, 'mail').homebrew).toStrictEqual([
    sword,
    { ...mail, uses: back },
  ]);
  expect(withHomebrewUseSpent(makeCharacter(), 'mail')).toStrictEqual(makeCharacter());
});

test('a new item goes after the others', () => {
  const one = withNewHomebrew(makeCharacter(), sword);
  expect(one.homebrew).toEqual([sword]);
  expect(withNewHomebrew(one, mail).homebrew).toEqual([sword, mail]);
});

describe('putting down', () => {
  const both = makeCharacter({ homebrew: [sword, mail] });

  test('takes the item away, and the list with the last one', () => {
    const one = withoutHomebrew(both, 'sword');
    expect(one.homebrew).toEqual([mail]);
    expect(withoutHomebrew(one, 'mail')).toStrictEqual(makeCharacter());
    expect(withoutHomebrew(makeCharacter(), 'mail')).toStrictEqual(makeCharacter());
  });

  test('is undone in the place the item had', () => {
    expect(withHomebrewRestored(withoutHomebrew(both, 'sword'), sword, 0)).toEqual(both);
    expect(withHomebrewRestored(withoutHomebrew(both, 'mail'), mail, 1)).toEqual(both);
    expect(withHomebrewRestored(makeCharacter(), mail, 0).homebrew).toEqual([mail]);
  });

  test('or leaves as it was the one that is still there', () => {
    const changed = withHomebrewEquipped(both, profile, 'mail', true);
    expect(withHomebrewRestored(changed, mail, 1)).toEqual(both);
  });
});

test('there is nothing to spend nor to recover for a character without items', () => {
  expect(withHomebrewUseSpent(makeCharacter(), 'mail')).toStrictEqual(makeCharacter());
  expect(withHomebrewRecovered(makeCharacter(), 'mail')).toStrictEqual(makeCharacter());
});
