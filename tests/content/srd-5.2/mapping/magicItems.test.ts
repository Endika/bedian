import { describe, expect, it } from 'vitest';
import type { ClassFixes } from '../../../../src/content/srd-5.2/mapping/fixes';
import { MissingTranslationError } from '../../../../src/content/srd-5.2/mapping/glossary';
import {
  assertMagicItemFixesUsed,
  assertMagicItemTextsUsed,
  MagicItemDataError,
  mapMagicItem,
  mapMagicItemCategories,
  mapMagicItemRarities,
  mapMagicItems,
} from '../../../../src/content/srd-5.2/mapping/magicItems';
import type { RawMagicItem } from '../../../../src/content/srd-5.2/mapping/raw';
import { makeGlossary, without } from './glossaryFixture';
import { noFixes } from './realFixes';

const glossary = makeGlossary();

const itemIds = new Set([
  'glaive',
  'greatsword',
  'longsword',
  'scimitar',
  'chain-mail',
  'chain-shirt',
  'studded-leather-armor',
]);

const raw = (overrides: Partial<RawMagicItem> = {}): RawMagicItem => ({
  index: 'bag-of-holding',
  variant: false,
  variants: [],
  attunement: false,
  rarity: { name: 'Uncommon' },
  desc: ['Wondrous Item', 'A bag.'],
  ...overrides,
});

const byId = (...items: RawMagicItem[]) => new Map(items.map((item) => [item.index, item]));

const map = (item: RawMagicItem, others: RawMagicItem[] = [], fixes: ClassFixes = noFixes) =>
  mapMagicItem(item, byId(item, ...others), itemIds, glossary, fixes);

describe('mapMagicItemCategories', () => {
  it('names the nine categories of the SRD in Spanish', () => {
    expect(mapMagicItemCategories(glossary)).toEqual([
      { id: 'armor', name: 'Armadura' },
      { id: 'weapon', name: 'Arma' },
      { id: 'potion', name: 'Poción' },
      { id: 'ring', name: 'Anillo' },
      { id: 'rod', name: 'Vara' },
      { id: 'scroll', name: 'Pergamino' },
      { id: 'staff', name: 'Bastón' },
      { id: 'wand', name: 'Varita' },
      { id: 'wondrous-item', name: 'Objeto maravilloso' },
    ]);
  });

  it('refuses a category without a name', () => {
    expect(() => mapMagicItemCategories(without(glossary, 'magicItemCategories', 'rod'))).toThrow(
      MissingTranslationError,
    );
  });
});

describe('mapMagicItemRarities', () => {
  it('names the six rarities and the variable one, from the common to the artifact', () => {
    expect(mapMagicItemRarities(glossary)).toEqual([
      { id: 'common', name: 'Común' },
      { id: 'uncommon', name: 'Infrecuente' },
      { id: 'rare', name: 'Rara' },
      { id: 'very-rare', name: 'Muy rara' },
      { id: 'legendary', name: 'Legendaria' },
      { id: 'artifact', name: 'Artefacto' },
      { id: 'varies', name: 'Rareza variable' },
    ]);
  });

  it('refuses a rarity without a name', () => {
    expect(() => mapMagicItemRarities(without(glossary, 'magicItemRarities', 'varies'))).toThrow(
      MissingTranslationError,
    );
  });
});

describe('mapMagicItem', () => {
  it('gives the name and the text in Spanish and the rest of the data', () => {
    expect(map(raw())).toEqual({
      id: 'bag-of-holding',
      name: 'Bolsa de contención',
      category: 'wondrous-item',
      rarity: 'uncommon',
      variants: [],
      attunement: null,
      base: null,
      description: 'Un espacio mayor.',
    });
  });

  it('refuses an item without text in Spanish', () => {
    expect(() => map(raw({ index: 'bag-of-tricks' }))).toThrow(MissingTranslationError);
  });

  it.each([
    ['Armor', 'armor'],
    ['Weapon', 'weapon'],
    ['Potion', 'potion'],
    ['Ring', 'ring'],
    ['Rod', 'rod'],
    ['Scroll', 'scroll'],
    ['Staff', 'staff'],
    ['Wand', 'wand'],
    ['Wondrous Item', 'wondrous-item'],
  ])('reads the type %s as the category %s', (type, category) => {
    expect(map(raw({ desc: [type, 'Text.'] })).category).toBe(category);
  });

  it.each(['Cloak', 'constructor', 'wondrous item'])('refuses the type %s', (type) => {
    expect(() => map(raw({ desc: [type, 'Text.'] }))).toThrow(MagicItemDataError);
    expect(() => map(raw({ desc: [type, 'Text.'] }))).toThrow(
      `Magic item "bag-of-holding" has an unsupported type "${type}"`,
    );
  });

  it('refuses a type line that opens a base and does not close it', () => {
    expect(() => map(raw({ desc: ['Weapon (Longsword', 'Text.'] }))).toThrow(
      'Magic item "bag-of-holding" has an unreadable type "Weapon (Longsword"',
    );
  });

  it.each([
    ['Common', 'common'],
    ['Uncommon', 'uncommon'],
    ['Rare', 'rare'],
    ['Very Rare', 'very-rare'],
    ['Legendary', 'legendary'],
    ['Artifact', 'artifact'],
  ])('reads the rarity %s as %s', (name, rarity) => {
    expect(map(raw({ rarity: { name } })).rarity).toBe(rarity);
  });

  it.each(['Mythic', 'constructor', 'Rare (+1)', ''])('refuses the rarity "%s"', (name) => {
    expect(() => map(raw({ rarity: { name } }))).toThrow(
      `Magic item "bag-of-holding" has an unsupported rarity "${name}"`,
    );
  });

  it('gives the rarity of an item that comes in several as variable', () => {
    expect(map(raw({ rarity: { name: 'Rarity Varies' } })).rarity).toBe('varies');
    expect(map(raw({ rarity: { name: 'Rarity Varies' } })).variants).toEqual([]);
  });

  it('describes the text of its table, whatever the lines of the description are', () => {
    expect(
      map(raw({ index: 'hat-of-many-spells', attunement: true, 'limited-to': 'Wizard' }))
        .description,
    ).toBe('Un sombrero.\nEfectos (1d100: Efecto)\n01: Algo.');
  });
});

describe('the versions of an item', () => {
  const weapon = (overrides: Partial<RawMagicItem> = {}) =>
    raw({
      index: 'weapon',
      desc: ['Weapon (Any Simple or Martial)', 'A bonus.'],
      rarity: { name: 'Uncommon (+1), Rare (+2), or Very Rare (+3)' },
      variants: [{ index: 'weapon-1' }, { index: 'weapon-2' }],
      ...overrides,
    });
  const versions = [
    raw({ index: 'weapon-1', variant: true, rarity: { name: 'Uncommon' } }),
    raw({ index: 'weapon-2', variant: true, rarity: { name: 'Rare (+2)' } }),
  ];

  it('are inside the item, with their own name and rarity, which varies', () => {
    const item = map(weapon(), versions);
    expect(item.rarity).toBe('varies');
    expect(item.variants).toEqual([
      { id: 'weapon-1', name: 'Arma +1', rarity: 'uncommon' },
      { id: 'weapon-2', name: 'Arma +2', rarity: 'rare' },
    ]);
  });

  it('refuse a version the data does not have', () => {
    expect(() => map(weapon(), [versions[0] as RawMagicItem])).toThrow(
      'Magic item "weapon" lists the unknown variant "weapon-2"',
    );
  });

  it('refuse a version without name in Spanish', () => {
    const lacking = [versions[0] as RawMagicItem, raw({ index: 'weapon-3', variant: true })];
    expect(() => map(weapon({ variants: [{ index: 'weapon-3' }] }), lacking)).toThrow(
      MissingTranslationError,
    );
  });

  it('refuse a version with a rarity that is not one', () => {
    const odd = [raw({ index: 'weapon-1', variant: true, rarity: { name: 'Strange (+1)' } })];
    expect(() => map(weapon({ variants: [{ index: 'weapon-1' }] }), odd)).toThrow(
      'Magic item "weapon-1" has an unsupported rarity "Strange"',
    );
  });

  describe('that the fix tables give', () => {
    const fixes: ClassFixes = {
      ...noFixes,
      magicItemVariants: {
        'bag-of-holding': [
          { id: 'potion-of-healing', rarity: 'common' },
          { id: 'potion-of-healing-greater', rarity: 'uncommon' },
        ],
      },
    };

    it('are added with the rarity of the table and the name of the glossary', () => {
      const item = map(raw({ rarity: { name: 'Rarity Varies' } }), [], fixes);
      expect(item.variants).toEqual([
        { id: 'potion-of-healing', name: 'Poción de curación', rarity: 'common' },
        { id: 'potion-of-healing-greater', name: 'Poción de curación (mayor)', rarity: 'uncommon' },
      ]);
      expect(item.rarity).toBe('varies');
    });

    it('are refused when the data already has versions', () => {
      expect(() => map(weapon({ index: 'bag-of-holding' }), versions, fixes)).toThrow(
        'Magic item "bag-of-holding" has variants in the data that the fix makes useless',
      );
    });

    it('make the rarity variable even when the data states a single one', () => {
      expect(map(raw({ rarity: { name: 'Uncommon' } }), [], fixes).rarity).toBe('varies');
    });

    it('do not touch the items without a fix', () => {
      expect(map(raw({ index: 'cloak-of-protection' }), [], fixes).variants).toEqual([]);
    });
  });
});

describe('the attunement of an item', () => {
  it('is none when the item does not need it', () => {
    expect(map(raw()).attunement).toBeNull();
  });

  it('is open to anyone when the data names nobody', () => {
    expect(map(raw({ index: 'cloak-of-protection', attunement: true })).attunement).toEqual({
      restriction: null,
    });
  });

  it('says who may attune to it, in Spanish', () => {
    const item = raw({ index: 'hat-of-many-spells', attunement: true, 'limited-to': 'Wizard' });
    expect(map(item).attunement).toEqual({ restriction: 'un mago' });
  });

  it('is not taken from the prototype of the fix tables', () => {
    const own = {
      ...glossary,
      magicItems: { constructor: { name: 'C', description: 'D.' } },
    };
    const item = raw({ index: 'constructor', attunement: true });
    const mapped = mapMagicItem(item, byId(item), itemIds, own, noFixes);
    expect(mapped.attunement).toStrictEqual({ restriction: null });
    expect(mapped.variants).toStrictEqual([]);
    expect(mapped.rarity).toBe('uncommon');
  });

  it('refuses a restriction the glossary lacks', () => {
    const item = raw({ attunement: true, 'limited-to': 'Wizard' });
    expect(() => map(item)).toThrow(
      'Magic item "bag-of-holding" has no attunement restriction in Spanish',
    );
  });

  it('refuses a restriction in Spanish the data does not need', () => {
    const item = raw({ index: 'hat-of-many-spells', attunement: true });
    expect(() => map(item)).toThrow(
      'Magic item "hat-of-many-spells" has a restriction it does not need',
    );
  });

  it('refuses a restriction on an item that needs no attunement', () => {
    expect(() => map(raw({ index: 'hat-of-many-spells' }))).toThrow(
      'Magic item "hat-of-many-spells" needs no attunement but has a restriction',
    );
    expect(() => map(raw({ 'limited-to': 'Wizard' }))).toThrow(
      'Magic item "bag-of-holding" needs no attunement but has a restriction',
    );
  });

  describe('when a fix gives the restriction', () => {
    const fixes: ClassFixes = {
      ...noFixes,
      magicItemRestrictions: { 'staff-of-power': 'un druida' },
    };

    it('takes it from the fix table', () => {
      const item = raw({ index: 'staff-of-power', attunement: true, 'limited-to': 'Druid' });
      expect(map(item, [], fixes).attunement).toEqual({ restriction: 'un druida' });
    });

    it('refuses a fix next to a restriction in the glossary', () => {
      const item = raw({ index: 'hat-of-many-spells', attunement: true, 'limited-to': 'Wizard' });
      const both = { ...noFixes, magicItemRestrictions: { 'hat-of-many-spells': 'una maga' } };
      expect(() => map(item, [], both)).toThrow(
        'Magic item "hat-of-many-spells" has a restriction fix that the glossary makes useless',
      );
    });

    it('does not mind a fix for another item', () => {
      const item = raw({ index: 'hat-of-many-spells', attunement: true, 'limited-to': 'Wizard' });
      expect(map(item, [], fixes).attunement).toEqual({ restriction: 'un mago' });
    });
  });
});

describe('the base of an item', () => {
  const sword = (base: string, index = 'vorpal-sword') =>
    raw({ index, desc: [`Weapon (${base})`, 'A sword.'] });

  it('is none when the type has no parentheses', () => {
    expect(map(raw()).base).toBeNull();
  });

  it('is the item of the profile the type names', () => {
    expect(map(sword('Longsword')).base).toEqual({ itemIds: ['longsword'], description: null });
  });

  it('is each item of a list, in the order of the data', () => {
    expect(map(sword('Glaive, Greatsword, Longsword, or Scimitar')).base).toEqual({
      itemIds: ['glaive', 'greatsword', 'longsword', 'scimitar'],
      description: null,
    });
  });

  it('is both items of a pair', () => {
    expect(map(raw({ desc: ['Armor (Chain Mail or Chain Shirt)', 'Mail.'] })).base).toEqual({
      itemIds: ['chain-mail', 'chain-shirt'],
      description: null,
    });
  });

  it('joins the words of a name with hyphens', () => {
    expect(map(raw({ desc: ['Armor (Studded Leather Armor)', 'Leather.'] })).base).toEqual({
      itemIds: ['studded-leather-armor'],
      description: null,
    });
  });

  it('is the text in Spanish when the item can be any of a category', () => {
    expect(
      map(raw({ index: 'weapon', desc: ['Weapon (Any Simple or Martial)', 'Bonus.'] })).base,
    ).toEqual({
      itemIds: [],
      description: 'cualquiera sencilla o marcial',
    });
  });

  it('refuses a category without its text in Spanish', () => {
    expect(() => map(raw({ desc: ['Weapon (Any Simple or Martial)', 'Bonus.'] }))).toThrow(
      'Magic item "bag-of-holding" has no base in Spanish',
    );
  });

  it('refuses a text in Spanish for items that are named', () => {
    expect(() => map(sword('Longsword', 'weapon'))).toThrow(
      'Magic item "weapon" has a base in Spanish it does not need',
    );
  });

  it('refuses a text in Spanish for an item without base', () => {
    expect(() => map(raw({ index: 'weapon' }))).toThrow(
      'Magic item "weapon" has a base in Spanish but no base',
    );
  });

  it('refuses an item the profile does not have', () => {
    expect(() => map(sword('Longsword or Lance'))).toThrow(
      'Magic item "vorpal-sword" has the unknown base "lance"',
    );
  });
});

describe('mapMagicItems', () => {
  const glossaryOf = (ids: readonly string[]) => ({
    ...glossary,
    magicItems: Object.fromEntries(
      ids.map((id) => [id, { name: id.toUpperCase(), description: `Texto de ${id}.` }]),
    ),
  });

  it('keeps each item once, without its versions, sorted by id', () => {
    const items = [
      raw({ index: 'zeta' }),
      raw({ index: 'alpha-1', variant: true }),
      raw({ index: 'alpha' }),
      raw({ index: 'mu' }),
    ];
    const mapped = mapMagicItems(items, itemIds, glossaryOf(['zeta', 'alpha', 'mu']), noFixes);
    expect(mapped.map(({ id, name }) => [id, name])).toEqual([
      ['alpha', 'ALPHA'],
      ['mu', 'MU'],
      ['zeta', 'ZETA'],
    ]);
  });

  it('finds the versions of an item among the data', () => {
    const items = [
      raw({
        index: 'weapon',
        desc: ['Weapon (Any Simple or Martial)', 'A bonus.'],
        rarity: { name: 'Rarity Varies' },
        variants: [{ index: 'weapon-1' }],
      }),
      raw({ index: 'weapon-1', variant: true, rarity: { name: 'Rare' } }),
    ];
    const mapped = mapMagicItems(items, itemIds, glossary, noFixes);
    expect(mapped).toHaveLength(1);
    expect(mapped[0]?.variants).toEqual([{ id: 'weapon-1', name: 'Arma +1', rarity: 'rare' }]);
  });
});

describe('assertMagicItemTextsUsed', () => {
  const data = [
    raw({ index: 'weapon' }),
    raw({ index: 'weapon-1', variant: true }),
    raw({ index: 'bag-of-holding' }),
  ];
  const texts = (items: readonly string[], variants: readonly string[]) => ({
    ...glossary,
    magicItems: Object.fromEntries(items.map((id) => [id, { name: id, description: id }])),
    magicItemVariants: Object.fromEntries(variants.map((id) => [id, { name: id }])),
  });

  it('accepts the texts of items and versions that exist, and none at all', () => {
    expect(() =>
      assertMagicItemTextsUsed(data, texts(['weapon', 'bag-of-holding'], ['weapon-1']), noFixes),
    ).not.toThrow();
    expect(() => assertMagicItemTextsUsed(data, texts([], []), noFixes)).not.toThrow();
  });

  it('refuses the text of an item that does not exist', () => {
    expect(() => assertMagicItemTextsUsed(data, texts(['weapon', 'ghost'], []), noFixes)).toThrow(
      'The Spanish text "ghost" of magicItems matches no magic item',
    );
  });

  it('refuses the text of an item that is only a version', () => {
    expect(() => assertMagicItemTextsUsed(data, texts(['weapon-1'], []), noFixes)).toThrow(
      'The Spanish text "weapon-1" of magicItems matches no magic item',
    );
  });

  it('refuses the text of a category or rarity that does not exist', () => {
    const extra = (group: 'magicItemCategories' | 'magicItemRarities') => ({
      ...texts(['weapon', 'bag-of-holding'], ['weapon-1']),
      [group]: { ...glossary[group], ghost: { name: 'Fantasma' } },
    });
    expect(() => assertMagicItemTextsUsed(data, extra('magicItemCategories'), noFixes)).toThrow(
      'The Spanish text "ghost" of magicItemCategories matches no magic item',
    );
    expect(() => assertMagicItemTextsUsed(data, extra('magicItemRarities'), noFixes)).toThrow(
      'The Spanish text "ghost" of magicItemRarities matches no magic item',
    );
  });

  it('refuses the text of a version that does not exist', () => {
    expect(() => assertMagicItemTextsUsed(data, texts([], ['weapon-9']), noFixes)).toThrow(
      'The Spanish text "weapon-9" of magicItemVariants matches no magic item',
    );
  });

  it('refuses the text of an item as a version', () => {
    expect(() => assertMagicItemTextsUsed(data, texts([], ['weapon']), noFixes)).toThrow(
      'The Spanish text "weapon" of magicItemVariants matches no magic item',
    );
  });

  it('accepts the text of a version that a fix gives', () => {
    const fixes: ClassFixes = {
      ...noFixes,
      magicItemVariants: { weapon: [{ id: 'potion-of-healing', rarity: 'common' }] },
    };
    expect(() =>
      assertMagicItemTextsUsed(data, texts([], ['potion-of-healing']), fixes),
    ).not.toThrow();
  });
});

describe('assertMagicItemFixesUsed', () => {
  const data = [
    raw({ index: 'staff-of-power', attunement: true, 'limited-to': 'Druid' }),
    raw({ index: 'bag-of-holding' }),
    raw({ index: 'weapon-1', variant: true }),
  ];

  it('accepts the fixes of items that need them, and none at all', () => {
    const fixes: ClassFixes = {
      ...noFixes,
      magicItemRestrictions: { 'staff-of-power': 'un druida' },
      magicItemVariants: {
        'bag-of-holding': [{ id: 'potion-of-healing', rarity: 'common' as const }],
      },
    };
    expect(() => assertMagicItemFixesUsed(data, fixes)).not.toThrow();
    expect(() => assertMagicItemFixesUsed(data, noFixes)).not.toThrow();
  });

  it('refuses a restriction for an item that has none', () => {
    const fixes = { ...noFixes, magicItemRestrictions: { 'bag-of-holding': 'un mago' } };
    expect(() => assertMagicItemFixesUsed(data, fixes)).toThrow(
      'The restriction fix of "bag-of-holding" matches no magic item with a restriction',
    );
  });

  it('refuses a restriction for an item that does not exist', () => {
    const fixes = { ...noFixes, magicItemRestrictions: { ghost: 'un mago' } };
    expect(() => assertMagicItemFixesUsed(data, fixes)).toThrow(
      'The restriction fix of "ghost" matches no magic item with a restriction',
    );
  });

  it('refuses an empty list of versions', () => {
    const fixes = { ...noFixes, magicItemVariants: { 'bag-of-holding': [] } };
    expect(() => assertMagicItemFixesUsed(data, fixes)).toThrow(
      'The variants fix of "bag-of-holding" is empty',
    );
  });

  it('refuses versions for an item that does not exist', () => {
    const fixes = { ...noFixes, magicItemVariants: { ghost: [] } };
    expect(() => assertMagicItemFixesUsed(data, fixes)).toThrow(
      'The variants fix of "ghost" matches no magic item',
    );
  });

  it('refuses versions for what is only a version', () => {
    const fixes = { ...noFixes, magicItemVariants: { 'weapon-1': [] } };
    expect(() => assertMagicItemFixesUsed(data, fixes)).toThrow(
      'The variants fix of "weapon-1" matches no magic item',
    );
  });
});

describe('MagicItemDataError', () => {
  it('names itself', () => {
    expect(new MagicItemDataError('x', 'is odd').name).toBe('MagicItemDataError');
  });
});
