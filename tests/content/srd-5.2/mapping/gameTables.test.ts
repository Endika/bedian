import { describe, expect, it } from 'vitest';
import type { ClassFixes } from '../../../../src/content/srd-5.2/mapping/fixes';
import {
  assertGameTextsUsed,
  mapAbbreviations,
  mapAbilityScoreGeneration,
  mapAlignments,
  mapLevelAdvancement,
  mapTraps,
  mapTravel,
  mapTrinkets,
  RANDOM_METHOD_TEXT,
} from '../../../../src/content/srd-5.2/mapping/gameTables';
import { MissingTranslationError } from '../../../../src/content/srd-5.2/mapping/glossary';
import { makeGlossary, without } from './glossaryFixture';
import { noFixes } from './realFixes';

const fixes: ClassFixes = {
  ...noFixes,
  abilityScoreGeneration: {
    standardArray: [15, 8],
    random: { rolls: 6, dice: 4, sides: 6, keepHighest: 3 },
    pointBuy: { budget: 27, costs: [{ score: 8, cost: 0 }] },
    standardArrayByClass: [{ classId: 'fighter', scores: { str: 15 } as never }],
  },
  levelAdvancement: {
    levelOneHitPoints: { fighter: 10 },
    fixedHitPoints: { fighter: 6 },
    stepIds: ['adjust-hit-points', 'choose-a-class'],
    spellbooks: { wizard: { initial: 6, perLevel: 2 } },
    meleeMasteryClassIds: ['barbarian'],
  },
  replacementRules: {
    fighter: {
      cantrips: null,
      prepared: null,
      bonusCantrips: null,
      fightingStyles: 0,
      choices: {},
    },
  },
  travel: {
    paces: [
      {
        id: 'slow',
        metresPerMinute: 60,
        kilometresPerHour: 3,
        kilometresPerDay: 27,
        effects: [{ mode: 'advantage', skillIds: ['perception'] }],
      },
      {
        id: 'fast',
        metresPerMinute: 120,
        kilometresPerHour: 6,
        kilometresPerDay: 45,
        effects: [],
      },
    ],
    terrains: [
      {
        id: 'arctic',
        maxPaceId: 'fast',
        encounterDistance: { count: 6, sides: 6, metresPerDie: 3 },
        foragingDc: 20,
        navigationDc: 10,
        searchDc: 10,
      },
      {
        id: 'forest',
        maxPaceId: 'normal',
        encounterDistance: { count: 2, sides: 8, metresPerDie: 3 },
        foragingDc: 10,
        navigationDc: 15,
        searchDc: 15,
      },
    ],
  },
  trapSeverities: [
    { id: 'hidden-pit', severities: [{ severity: 'moderate', minLevel: 1, maxLevel: 4 }] },
  ],
};

describe('mapAbilityScoreGeneration', () => {
  it('adds the Spanish text of the random method to the numbers', () => {
    expect(mapAbilityScoreGeneration(makeGlossary(), fixes)).toStrictEqual({
      standardArray: [15, 8],
      random: { rolls: 6, dice: 4, sides: 6, keepHighest: 3, description: 'Tira 4d6.' },
      pointBuy: { budget: 27, costs: [{ score: 8, cost: 0 }] },
      standardArrayByClass: [{ classId: 'fighter', scores: { str: 15 } }],
    });
  });

  it('refuses a glossary without the text', () => {
    expect(() =>
      mapAbilityScoreGeneration(without(makeGlossary(), 'texts', RANDOM_METHOD_TEXT), fixes),
    ).toThrow(new MissingTranslationError('texts', RANDOM_METHOD_TEXT));
  });
});

describe('mapLevelAdvancement', () => {
  it('lists the steps in the order of the fix with the text of the glossary', () => {
    expect(mapLevelAdvancement(makeGlossary(), fixes)).toStrictEqual({
      levelOneHitPoints: { fighter: 10 },
      fixedHitPoints: { fighter: 6 },
      spellbooks: { wizard: { initial: 6, perLevel: 2 } },
      replacements: {
        fighter: {
          cantrips: null,
          prepared: null,
          bonusCantrips: null,
          fightingStyles: 0,
          choices: {},
        },
      },
      meleeMasteryClassIds: ['barbarian'],
      steps: [
        {
          id: 'adjust-hit-points',
          name: 'Ajustar los puntos de golpe',
          description: 'Tira el dado.',
        },
        { id: 'choose-a-class', name: 'Elegir una clase', description: 'La misma.' },
      ],
    });
  });

  it('refuses a step the glossary lacks', () => {
    expect(() =>
      mapLevelAdvancement(
        without(makeGlossary(), 'levelAdvancementSteps', 'choose-a-class'),
        fixes,
      ),
    ).toThrow(new MissingTranslationError('levelAdvancementSteps', 'choose-a-class'));
  });
});

describe('mapTravel', () => {
  it('names the paces and gives the terrains their names and notes', () => {
    const travel = mapTravel(makeGlossary(), fixes);
    expect(travel.paces).toStrictEqual([
      {
        id: 'slow',
        name: 'Lento',
        metresPerMinute: 60,
        kilometresPerHour: 3,
        kilometresPerDay: 27,
        effects: [{ mode: 'advantage', skillIds: ['perception'] }],
      },
      {
        id: 'fast',
        name: 'Rápido',
        metresPerMinute: 120,
        kilometresPerHour: 6,
        kilometresPerDay: 45,
        effects: [],
      },
    ]);
    expect(travel.terrains).toStrictEqual([
      {
        id: 'arctic',
        name: 'Glacial',
        note: 'Hace falta equipo.',
        maxPaceId: 'fast',
        encounterDistance: { count: 6, sides: 6, metresPerDie: 3 },
        foragingDc: 20,
        navigationDc: 10,
        searchDc: 10,
      },
      {
        id: 'forest',
        name: 'Bosque',
        note: null,
        maxPaceId: 'normal',
        encounterDistance: { count: 2, sides: 8, metresPerDie: 3 },
        foragingDc: 10,
        navigationDc: 15,
        searchDc: 15,
      },
    ]);
  });

  it('refuses a pace or a terrain the glossary lacks', () => {
    expect(() => mapTravel(without(makeGlossary(), 'travelPaces', 'slow'), fixes)).toThrow(
      new MissingTranslationError('travelPaces', 'slow'),
    );
    expect(() => mapTravel(without(makeGlossary(), 'travelTerrains', 'forest'), fixes)).toThrow(
      new MissingTranslationError('travelTerrains', 'forest'),
    );
  });
});

describe('mapAbbreviations', () => {
  it('orders the short forms by the Spanish alphabet', () => {
    expect(mapAbbreviations(makeGlossary())).toStrictEqual([
      { id: 'ac', abbreviation: 'CA', meaning: 'Clase de armadura' },
      { id: 'cha', abbreviation: 'Car', meaning: 'Carisma' },
      { id: 'xp', abbreviation: 'PX', meaning: 'Punto(s) de experiencia' },
    ]);
  });
});

describe('mapAlignments', () => {
  it('keeps the alignments in the order of the glossary', () => {
    expect(mapAlignments(makeGlossary())).toStrictEqual([
      { id: 'lawful-good', name: 'Legal bueno' },
      { id: 'neutral', name: 'Neutral' },
    ]);
  });
});

describe('mapTrinkets', () => {
  it('numbers the trinkets by the roll that gives them', () => {
    expect(mapTrinkets(makeGlossary())).toStrictEqual([
      { id: '1', roll: 1, description: 'Una piedra.' },
      { id: '2', roll: 2, description: 'Una pluma.' },
      { id: '10', roll: 10, description: 'Un botón.' },
    ]);
  });
});

describe('mapTraps', () => {
  it('joins the levels of the fix to the text of the glossary', () => {
    expect(mapTraps(makeGlossary(), fixes)).toStrictEqual([
      {
        id: 'hidden-pit',
        name: 'Pozo escondido',
        severities: [{ severity: 'moderate', minLevel: 1, maxLevel: 4 }],
        trigger: 'Pisar la tapa.',
        duration: 'Instantánea',
        description: 'Un pozo.',
        countermeasures: 'Detectar.',
        scaling: 'A niveles superiores.',
        levelTable: { columns: ['Niveles', 'Daño'], rows: [['5–10', '10']] },
      },
    ]);
  });

  it('refuses a trap the glossary lacks', () => {
    expect(() => mapTraps(without(makeGlossary(), 'traps', 'hidden-pit'), fixes)).toThrow(
      new MissingTranslationError('traps', 'hidden-pit'),
    );
  });
});

describe('assertGameTextsUsed', () => {
  it('accepts texts that the data uses', () => {
    expect(() => assertGameTextsUsed(makeGlossary(), fixes)).not.toThrow();
  });

  it.each([
    ['traps', 'hidden-pit'],
    ['travelPaces', 'fast'],
    ['travelTerrains', 'arctic'],
    ['levelAdvancementSteps', 'adjust-hit-points'],
    ['texts', RANDOM_METHOD_TEXT],
  ] as const)('refuses a %s text the data does not use', (group, id) => {
    const unused: ClassFixes = {
      ...fixes,
      trapSeverities: group === 'traps' ? [] : fixes.trapSeverities,
      travel: {
        paces:
          group === 'travelPaces'
            ? fixes.travel.paces.filter((p) => p.id !== id)
            : fixes.travel.paces,
        terrains:
          group === 'travelTerrains'
            ? fixes.travel.terrains.filter((t) => t.id !== id)
            : fixes.travel.terrains,
      },
      levelAdvancement: {
        ...fixes.levelAdvancement,
        stepIds:
          group === 'levelAdvancementSteps'
            ? fixes.levelAdvancement.stepIds.filter((step) => step !== id)
            : fixes.levelAdvancement.stepIds,
      },
    };
    const glossary =
      group === 'texts'
        ? { ...makeGlossary(), texts: { ...makeGlossary().texts, extra: 'x' } }
        : makeGlossary();
    const expected = group === 'texts' ? 'extra' : id;
    expect(() => assertGameTextsUsed(glossary, group === 'texts' ? fixes : unused)).toThrow(
      `The Spanish text "${group}" "${expected}" matches no data`,
    );
  });
});
