import { describe, expect, test } from 'vitest';
import type { HomebrewItem } from '../../../src/domain/character/Homebrew';
import {
  characterAtTable,
  type HomebrewTable,
  homebrewContent,
  homebrewStanding,
} from '../../../src/domain/mechanics/homebrewAtTable';
import { srdHomebrew } from '../../../src/domain/mechanics/srd/srdHomebrew';
import { classLevels, makeCharacter, srdProfile } from '../character/characterFixtures';
import { homebrew } from '../character/homebrewFixtures';

const profile = await srdProfile();
const HERE = 'c1';
const strong = homebrew({ id: 'strong', effects: [{ kind: 'attack', bonus: 3 }] });
const local = homebrew({
  id: 'local',
  origin: { kind: 'campaign', campaignId: HERE, campaignName: 'La cripta' },
});
const table = (over: Partial<HomebrewTable> = {}): HomebrewTable => ({
  campaignId: HERE,
  humanGm: true,
  rulings: [],
  ...over,
});
const ruled = (item: HomebrewItem, verdict: 'accepted' | 'plain') => ({
  itemId: item.id,
  content: homebrewContent(item),
  verdict,
});
const standing = (item: HomebrewItem, over: Partial<HomebrewTable> = {}, level = 1) =>
  homebrewStanding(item, level, table(over), srdHomebrew, profile);

describe('how an item stands', () => {
  test('what fits and comes from elsewhere counts without asking', () => {
    expect(standing(homebrew())).toBe('counts');
    expect(standing({ ...local, origin: { ...local.origin, campaignId: 'c2' } as never })).toBe(
      'counts',
    );
  });

  test('what does not fit waits, until the level of the character allows it', () => {
    expect(standing(strong)).toBe('waiting');
    expect(standing(strong, {}, 11)).toBe('counts');
  });

  test('what was made for this table waits, though it fits', () => {
    expect(standing(local)).toBe('waiting');
  });

  test('what was decided holds, for that item and as long as it does not change', () => {
    expect(standing(strong, { rulings: [ruled(strong, 'accepted')] })).toBe('counts');
    expect(standing(homebrew(), { rulings: [ruled(homebrew(), 'plain')] })).toBe('plain');
    expect(standing(strong, { rulings: [{ ...ruled(strong, 'accepted'), itemId: 'x' }] })).toBe(
      'waiting',
    );
    const changed: HomebrewItem = { ...strong, effects: [{ kind: 'attack', bonus: 9 }] };
    expect(standing(changed, { rulings: [ruled(strong, 'accepted')] })).toBe('waiting');
  });

  test('with the AI as game master only the rules count', () => {
    const rulings = [ruled(strong, 'accepted')];
    expect(standing(strong, { humanGm: false, rulings })).toBe('plain');
    expect(standing(local, { humanGm: false })).toBe('counts');
  });
});

describe('the content a decision is about', () => {
  const uses = { kind: 'charges', maximum: 3, left: 3, whenSpent: 'gone' } as const;
  const content = homebrewContent(homebrew({ uses }));

  test('does not change with what is left of it, nor by wearing it', () => {
    expect(homebrewContent(homebrew({ uses: { ...uses, left: 0 }, equipped: false }))).toBe(
      content,
    );
    expect(homebrewContent(homebrew({ uses: { kind: 'daily', spent: true } }))).toBe(
      homebrewContent(homebrew({ uses: { kind: 'daily', spent: false } })),
    );
  });

  test('is written as the decisions already kept have it', () => {
    const item = homebrew({ uses: { kind: 'always' } });
    expect(homebrewContent(item)).toBe(
      JSON.stringify([item.name, item.baseItemId, item.effects, item.cost, 'always']),
    );
  });

  test.each<Partial<HomebrewItem>>([
    { uses: { ...uses, maximum: 4 } },
    { uses: { ...uses, whenSpent: 'recharge' } },
    { uses: { kind: 'always' } },
    { uses, name: 'Otra' },
    { uses, baseItemId: 'club' },
    { uses, cost: 'Pesa' },
    { uses, effects: [] },
  ])('changes with %j', (over) => {
    expect(homebrewContent(homebrew(over))).not.toBe(content);
  });
});

describe('a character at a table', () => {
  test('has nothing special from what does not count there', () => {
    const character = makeCharacter({ homebrew: [homebrew(), strong] });
    expect(characterAtTable(character, table(), srdHomebrew, profile).homebrew).toEqual([
      homebrew(),
      { ...strong, effects: [] },
    ]);
  });

  test('is measured by all its levels', () => {
    const classes = [classLevels('fighter', 6), classLevels('rogue', 5)];
    const character = makeCharacter({ classes, homebrew: [strong] });
    expect(characterAtTable(character, table(), srdHomebrew, profile)).toEqual(character);
  });

  test('is the same without homebrew items', () => {
    const character = makeCharacter();
    expect(characterAtTable(character, table(), srdHomebrew, profile)).toBe(character);
  });
});

test('a spell counts from the level that could cast it', () => {
  const spell = homebrew({ baseItemId: 'fireball', baseKind: 'spell', effects: [] });
  expect(standing(spell, {}, 4)).toBe('waiting');
  expect(standing(spell, {}, 5)).toBe('counts');
});

test('the item and the spell that share an id are not the same to a decision', () => {
  const shield = homebrew({ baseItemId: 'shield' });
  expect(homebrewContent({ ...shield, baseKind: 'spell' })).not.toBe(homebrewContent(shield));
});
