import { describe, expect, test } from 'vitest';
import { clearedBy } from '../../../../src/application/character/wizard/cleared';
import {
  emptyDraft,
  emptyFeatDraft,
  type RootChoice,
  type WizardDraft,
} from '../../../../src/application/character/wizard/draft';
import { CHARACTER_ID, SEED } from './wizardHarness';

const empty = emptyDraft(SEED, CHARACTER_ID);
const purchases = [{ itemId: 'rope', quantity: 1 }];
const featPicks = [
  ['an ability', { abilityId: 'int' }],
  ['a cantrip', { cantripIds: ['light'] }],
  ['a spell', { spellIds: ['shield'] }],
  ['a skill', { skillIds: ['arcana'] }],
  ['a tool', { toolIds: ['dice'] }],
] as const;

const TABLE: readonly (readonly [RootChoice, string, Partial<WizardDraft>])[] = [
  ['class', 'habilidades', { skillIds: ['arcana'] }],
  ['class', 'pericia', { expertiseSkillIds: ['arcana'] }],
  ['class', 'herramientas', { toolIds: ['dice'] }],
  ['class', 'opciones de clase', { featureChoices: { feature: { style: ['archery'] } } }],
  ['class', 'maestrías con armas', { masteryIds: ['flail'] }],
  ['class', 'paquete de equipo de la clase', { classPackageId: 'a' }],
  ['class', 'objetos elegidos del equipo', { categoryItems: { 'gaming-sets': 'dice' } }],
  ['class', 'compras', { purchases }],
  ['class', 'conjuros', { spells: { cantripIds: ['light'], preparedIds: [], spellbookIds: [] } }],
  ['background', 'mejora de características', { increasePlusTwo: 'str' }],
  ['background', 'mejora de características', { increasePlusOne: 'con' }],
  ['background', 'herramienta del trasfondo', { backgroundToolId: 'dice' }],
  ['background', 'paquete de equipo del trasfondo', { backgroundPackageId: 'b' }],
  ['background', 'objetos elegidos del equipo', { categoryItems: { 'gaming-sets': 'dice' } }],
  ['background', 'compras', { purchases }],
  ...featPicks.map(
    ([, picks]) =>
      [
        'background',
        'conjuros de la dote del trasfondo',
        { backgroundFeat: { ...emptyFeatDraft, ...picks } },
      ] as const,
  ),
  ['species', 'elecciones de la especie', { speciesChoices: { skillful: 'stealth' } }],
  ['species', 'aptitud mágica de la especie', { speciesAbility: 'wis' }],
  ...featPicks.map(
    ([, picks]) =>
      ['species', 'dote de la especie', { speciesFeat: { ...emptyFeatDraft, ...picks } }] as const,
  ),
];

describe('what a change of class, background or species took away', () => {
  test.each(TABLE)('%s: only %s held, and then gone', (cause, label, held) => {
    const before = { ...empty, ...held } as WizardDraft;
    expect(clearedBy(cause, before, empty)).toEqual({ cause, fields: [label] });
  });

  test('a full draft names every field of the cause, in order', () => {
    const full = {
      ...empty,
      skillIds: ['arcana'],
      expertiseSkillIds: ['arcana'],
      toolIds: ['dice'],
      featureChoices: { feature: { style: ['archery'] } },
      masteryIds: ['flail'],
      classPackageId: 'a',
      categoryItems: { 'gaming-sets': 'dice' },
      purchases,
      spells: { cantripIds: ['light'], preparedIds: [], spellbookIds: [] },
      increasePlusTwo: 'str',
      increasePlusOne: 'con',
      backgroundToolId: 'dice',
      backgroundPackageId: 'b',
      backgroundFeat: { ...emptyFeatDraft, cantripIds: ['light'] },
      speciesChoices: { skillful: 'stealth' },
      speciesAbility: 'wis',
      speciesFeat: { ...emptyFeatDraft, spellIds: ['shield'] },
    } as WizardDraft;
    expect(clearedBy('class', full, empty)).toEqual({
      cause: 'class',
      fields: [
        'habilidades',
        'pericia',
        'herramientas',
        'opciones de clase',
        'maestrías con armas',
        'paquete de equipo de la clase',
        'objetos elegidos del equipo',
        'compras',
        'conjuros',
      ],
    });
    expect(clearedBy('background', full, empty)).toEqual({
      cause: 'background',
      fields: [
        'mejora de características',
        'herramienta del trasfondo',
        'paquete de equipo del trasfondo',
        'objetos elegidos del equipo',
        'compras',
        'conjuros de la dote del trasfondo',
      ],
    });
    expect(clearedBy('species', full, empty)).toEqual({
      cause: 'species',
      fields: ['elecciones de la especie', 'aptitud mágica de la especie', 'dote de la especie'],
    });
  });

  test('what was empty before, and what is still the same after, is not told', () => {
    const held = { ...empty, skillIds: ['arcana'], masteryIds: ['flail'] };
    expect(clearedBy('class', empty, empty)).toBeNull();
    expect(clearedBy('class', held, held)).toBeNull();
    expect(clearedBy('class', held, { ...held, masteryIds: [] })).toEqual({
      cause: 'class',
      fields: ['maestrías con armas'],
    });
    expect(clearedBy('class', held, { ...held, skillIds: ['history'] })).toEqual({
      cause: 'class',
      fields: ['habilidades'],
    });
  });

  test.each([
    ['nothing', { backgroundToolId: null }, { backgroundToolId: 'dice' }],
    ['an empty list', { toolIds: [] }, { toolIds: ['dice'] }],
    ['a map without picks', { featureChoices: {} }, { featureChoices: { a: { b: ['x'] } } }],
    [
      'a map of empty lists',
      { featureChoices: { a: { b: [] } } },
      { featureChoices: { a: { b: ['x'] } } },
    ],
    [
      'a list of nothing',
      { increasePlusTwo: null, increasePlusOne: null },
      { increasePlusTwo: 'str' },
    ],
  ] as const)(
    '%s before is not something that was lost, even if what comes after differs',
    (_, was, now) => {
      const cause = 'increasePlusTwo' in was ? 'background' : 'class';
      expect(
        clearedBy(cause, { ...empty, ...was } as WizardDraft, { ...empty, ...now } as WizardDraft),
      ).toBeNull();
    },
  );

  test('a map holding something counts as held, however deep', () => {
    const before = { ...empty, featureChoices: { a: { b: ['x'] } } };
    expect(clearedBy('class', before, empty)).toEqual({
      cause: 'class',
      fields: ['opciones de clase'],
    });
  });
});
