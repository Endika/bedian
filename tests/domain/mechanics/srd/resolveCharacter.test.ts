import { describe, expect, it } from 'vitest';
import type { Character } from '../../../../src/domain/character/Character';
import {
  CharacterRulesError,
  type CharacterRulesReason,
} from '../../../../src/domain/character/CharacterRulesError';
import { MechanicsError } from '../../../../src/domain/mechanics/MechanicsError';
import { resolveCharacter } from '../../../../src/domain/mechanics/srd/resolveCharacter';
import { srdDerivation } from '../../../../src/domain/mechanics/srd/srdDerivation';
import type { RuleProfile } from '../../../../src/domain/rules/RuleProfile';
import {
  carried,
  classLevels,
  feat,
  makeCharacter,
  srdProfile,
  worn,
} from '../../character/characterFixtures';
import { homebrew } from '../../character/homebrewFixtures';
import { spellsOf } from '../../character/spells';

const profile: RuleProfile = await srdProfile();

const proficiencies = (overrides: Partial<Character['proficiencies']>) => ({
  ...makeCharacter().proficiencies,
  ...overrides,
});

function refusal(character: Character, against: RuleProfile = profile): CharacterRulesError {
  try {
    srdDerivation.derive(character, against);
  } catch (error) {
    expect(error).toBeInstanceOf(CharacterRulesError);
    return error as CharacterRulesError;
  }
  throw new Error('The character was accepted');
}

function expectRefusal(
  character: Character,
  reason: CharacterRulesReason,
  reference: string,
  against: RuleProfile = profile,
): void {
  const error = refusal(character, against);
  expect(error.reason).toBe(reason);
  expect(error.reference).toBe(reference);
}

describe('a character the profile cannot work out', () => {
  it.each<[string, Partial<Character>, CharacterRulesReason, string]>([
    ['an unknown class', { classes: [classLevels('artificer', 1)] }, 'unknown-class', 'artificer'],
    [
      'a second class that is unknown',
      { classes: [classLevels('fighter', 1), classLevels('artificer', 1)] },
      'unknown-class',
      'artificer',
    ],
    [
      'a subclass of another class',
      { classes: [classLevels('fighter', 3, { subclassId: 'evoker' })] },
      'unknown-subclass',
      'evoker',
    ],
    [
      'a class taken twice',
      { classes: [classLevels('fighter', 2), classLevels('wizard', 1), classLevels('fighter', 1)] },
      'duplicate-class',
      'fighter',
    ],
    [
      'a species choice the species does not have',
      { speciesChoices: { 'keen-senses': 'perception' } },
      'unknown-species-choice',
      'keen-senses',
    ],
    [
      'a lineage the species does not have',
      { speciesId: 'elf', speciesChoices: { 'elven-lineage': 'elven-lineage-orc' } },
      'unknown-species-choice',
      'elven-lineage:elven-lineage-orc',
    ],
    [
      'a skill the choice does not offer',
      { speciesId: 'elf', speciesChoices: { 'keen-senses': 'athletics' } },
      'unknown-species-choice',
      'keen-senses:athletics',
    ],
    [
      'a feat of another category than the choice asks for',
      { speciesChoices: { versatile: 'grappler' } },
      'unknown-species-choice',
      'versatile:grappler',
    ],
    [
      'a feat that does not exist for the choice',
      { speciesChoices: { versatile: 'sharpshooter' } },
      'unknown-species-choice',
      'versatile:sharpshooter',
    ],
    [
      'a feat that came from a class the profile lacks',
      {
        feats: [
          feat('ability-score-improvement', {
            source: { kind: 'class', classId: 'artificer', level: 4 },
          }),
        ],
      },
      'unknown-class',
      'artificer',
    ],
    [
      'a feature the classes do not have',
      { classFeatureChoices: { 'cleric-divine-order': { order: ['protector'] } } },
      'unknown-class-feature-choice',
      'cleric-divine-order',
    ],
    [
      'a feature that does not exist',
      { classFeatureChoices: { 'fighter-ghost': { order: ['protector'] } } },
      'unknown-class-feature-choice',
      'fighter-ghost',
    ],
    [
      'a choice the feature does not have',
      {
        classes: [classLevels('cleric', 1)],
        classFeatureChoices: { 'cleric-divine-order': { rank: ['protector'] } },
      },
      'unknown-class-feature-choice',
      'cleric-divine-order.rank:protector',
    ],
    [
      'an option the choice does not have',
      {
        classes: [classLevels('cleric', 1)],
        classFeatureChoices: { 'cleric-divine-order': { order: ['warden'] } },
      },
      'unknown-class-feature-choice',
      'cleric-divine-order.order:warden',
    ],
    [
      'a choice of a feature that does not pick options',
      {
        classes: [classLevels('fighter', 4)],
        classFeatureChoices: { 'fighter-ability-score-improvement': { feat: ['alert'] } },
      },
      'unknown-class-feature-choice',
      'fighter-ability-score-improvement.feat:alert',
    ],
    [
      'a choice of skills picked as if it had options',
      {
        classes: [classLevels('rogue', 1)],
        classFeatureChoices: { 'rogue-expertise': { expertise: ['stealth'] } },
      },
      'unknown-class-feature-choice',
      'rogue-expertise.expertise:stealth',
    ],
    [
      'an alternative the fighting style of the class lacks',
      {
        classes: [classLevels('fighter', 1)],
        classFeatureChoices: { 'fighter-fighting-style': { style: ['blessed-warrior'] } },
      },
      'unknown-class-feature-choice',
      'fighter-fighting-style.style:blessed-warrior',
    ],
    [
      'a feature of a subclass that was not picked',
      {
        classes: [classLevels('sorcerer', 3)],
        classFeatureChoices: { 'draconic-sorcery-draconic-resilience': { x: ['y'] } },
      },
      'unknown-class-feature-choice',
      'draconic-sorcery-draconic-resilience',
    ],
    ['an unknown species', { speciesId: 'tabaxi' }, 'unknown-species', 'tabaxi'],
    ['an unknown background', { backgroundId: 'hermit' }, 'unknown-background', 'hermit'],
    [
      'an unknown feat among known ones',
      {
        feats: [feat('alert'), feat('sharpshooter')],
      },
      'unknown-feat',
      'sharpshooter',
    ],
    [
      'an unknown skill',
      { proficiencies: proficiencies({ skillIds: ['stealth', 'juggling'] }) },
      'unknown-skill',
      'juggling',
    ],
    [
      'an unknown skill of expertise',
      { proficiencies: proficiencies({ expertiseSkillIds: ['juggling'] }) },
      'unknown-skill',
      'juggling',
    ],
    [
      'an unknown language',
      { proficiencies: proficiencies({ languageIds: ['common', 'klingon'] }) },
      'unknown-language',
      'klingon',
    ],
    [
      'an unknown tool',
      { proficiencies: proficiencies({ toolIds: ['sonic-screwdriver'] }) },
      'unknown-item',
      'sonic-screwdriver',
    ],
    [
      'an unknown background tool',
      { proficiencies: proficiencies({ backgroundToolId: 'sonic-screwdriver' }) },
      'unknown-item',
      'sonic-screwdriver',
    ],
    [
      'a coin of a currency the profile lacks',
      { coins: { doubloon: 3 } },
      'unknown-currency',
      'doubloon',
    ],
    [
      'a purchase of an item the profile lacks',
      {
        creation: {
          ...makeCharacter().creation,
          purchases: [{ itemId: 'lightsaber', quantity: 1 }],
        },
      },
      'unknown-item',
      'lightsaber',
    ],
    [
      'an unknown weapon proficiency',
      { proficiencies: proficiencies({ weaponIds: ['lightsaber'] }) },
      'unknown-item',
      'lightsaber',
    ],
    [
      'a homebrew item made from nothing known',
      { homebrew: [homebrew(), homebrew({ baseItemId: 'fireball' })] },
      'unknown-item',
      'fireball',
    ],
    [
      'a homebrew spell made from nothing known',
      {
        homebrew: [
          homebrew({ baseItemId: 'fireball', baseKind: 'spell' }),
          homebrew({ baseItemId: 'scimitar', baseKind: 'spell' }),
        ],
      },
      'unknown-spell',
      'scimitar',
    ],
    [
      'an unknown item of the equipment',
      { equipment: [carried('rope'), carried('lightsaber')] },
      'unknown-item',
      'lightsaber',
    ],
    [
      'an unknown known spell',
      { spells: spellsOf({ wizard: { cantripIds: ['wish-2'] } }) },
      'unknown-spell',
      'wish-2',
    ],
    [
      'an unknown prepared spell',
      { spells: spellsOf({ wizard: { preparedIds: ['wish-2'] } }) },
      'unknown-spell',
      'wish-2',
    ],
    [
      'two armors worn at once',
      { equipment: [worn('leather-armor'), worn('chain-mail')] },
      'several-armors',
      'chain-mail,leather-armor',
    ],
  ])('is refused for %s', (_name, overrides, reason, reference) => {
    expectRefusal(makeCharacter(overrides), reason, reference);
  });

  it.each<[string, Partial<Character>, CharacterRulesReason, string]>([
    [
      'a skill picked for the feat of the species',
      {
        speciesChoices: { skillful: 'stealth', versatile: 'skilled' },
        originFeats: {
          background: null,
          species: { kind: 'proficiencies', skillIds: ['juggling'], toolIds: [] },
        },
      },
      'unknown-skill',
      'juggling',
    ],
    [
      'a tool picked for the feat of the species',
      {
        speciesChoices: { skillful: 'stealth', versatile: 'skilled' },
        originFeats: {
          background: null,
          species: { kind: 'proficiencies', skillIds: [], toolIds: ['sonic-screwdriver'] },
        },
      },
      'unknown-item',
      'sonic-screwdriver',
    ],
    [
      'a spell picked for the feat of the background',
      {
        originFeats: {
          background: {
            kind: 'spells',
            listClassId: 'wizard',
            abilityId: 'int',
            cantripIds: ['wish-2'],
            spellIds: [],
          },
          species: null,
        },
      },
      'unknown-spell',
      'wish-2',
    ],
    [
      'a spell of a feat taken with a level',
      {
        feats: [
          feat('magic-initiate', {
            choices: {
              kind: 'spells',
              listClassId: 'wizard',
              abilityId: 'int',
              cantripIds: [],
              spellIds: ['wish-3'],
            },
          }),
        ],
      },
      'unknown-spell',
      'wish-3',
    ],
    [
      'a skill of a feat taken with a level',
      {
        feats: [
          feat('skilled', {
            choices: { kind: 'proficiencies', skillIds: ['juggling'], toolIds: [] },
          }),
        ],
      },
      'unknown-skill',
      'juggling',
    ],
    [
      'a pick under a choice the feature has not, even for an option it has elsewhere',
      {
        classes: [classLevels('cleric', 1)],
        classFeatureChoices: { 'cleric-divine-order': { other: ['protector'] } },
      },
      'unknown-class-feature-choice',
      'cleric-divine-order.other:protector',
    ],
  ])('is refused for %s', (_name, overrides, reason, reference) => {
    expectRefusal(makeCharacter(overrides), reason, reference);
  });

  it('gets the feat of the species once, the first it was given', () => {
    const twoFeats: RuleProfile = {
      ...profile,
      species: profile.species.map((entry) =>
        entry.id === 'human'
          ? {
              ...entry,
              choices: [
                ...entry.choices,
                ...entry.choices
                  .filter(({ kind }) => kind === 'feat')
                  .map((choice) => ({ ...choice, id: 'second' })),
              ],
            }
          : entry,
      ),
    } as never;
    const resolved = resolveCharacter(
      makeCharacter({
        speciesChoices: { skillful: 'stealth', versatile: 'alert', second: 'skilled' },
      }),
      twoFeats,
    );
    expect(resolved.originFeats.map(({ source, feat: found }) => [source, found.id])).toStrictEqual(
      [
        ['background', 'savage-attacker'],
        ['species', 'alert'],
      ],
    );
  });

  it('is refused for an origin feat that the profile lacks', () => {
    const ghost: RuleProfile = {
      ...profile,
      backgrounds: profile.backgrounds.map((entry) =>
        entry.id === 'soldier' ? { ...entry, originFeat: 'ghost' } : entry,
      ),
    };
    expectRefusal(makeCharacter(), 'unknown-feat', 'ghost', ghost);
  });

  it('is refused for two shields worn at once', () => {
    const twoShields = {
      ...profile,
      armors: [...profile.armors, { ...shieldOf(profile), id: 'tower-shield' }],
    };
    expectRefusal(
      makeCharacter({ equipment: [worn('tower-shield'), worn('shield')] }),
      'several-shields',
      'shield,tower-shield',
      twoShields,
    );
  });

  it('counts a piece of equipment listed twice as one', () => {
    expect(() =>
      srdDerivation.derive(makeCharacter({ equipment: [worn('shield'), worn('shield')] }), profile),
    ).not.toThrow();
  });

  it('is refused without a class', () => {
    expectRefusal(makeCharacter({ classes: [] }), 'no-class', 'character-1');
  });

  it.each([0, -1, 1.5, Number.NaN])('is refused for a class level of %s', (level) => {
    expectRefusal(
      makeCharacter({ classes: [classLevels('fighter', level)] }),
      'invalid-level',
      String(level),
    );
  });

  it('is refused above the maximum level of the profile, counting every class', () => {
    expect(() =>
      srdDerivation.derive(makeCharacter({ classes: [classLevels('fighter', 20)] }), profile),
    ).not.toThrow();
    expectRefusal(makeCharacter({ classes: [classLevels('fighter', 21)] }), 'invalid-level', '21');
    expectRefusal(
      makeCharacter({ classes: [classLevels('fighter', 12), classLevels('wizard', 9)] }),
      'invalid-level',
      '21',
    );
    expect(() =>
      srdDerivation.derive(
        makeCharacter({ classes: [classLevels('fighter', 12), classLevels('wizard', 8)] }),
        profile,
      ),
    ).not.toThrow();
  });

  it('is refused when a layer removed the class it plays', () => {
    const withoutWizard = {
      ...profile,
      classes: profile.classes.filter(({ id }) => id !== 'wizard'),
    };
    expectRefusal(
      makeCharacter({ classes: [classLevels('wizard', 3)] }),
      'unknown-class',
      'wizard',
      withoutWizard,
    );
  });

  it('is refused when a layer removed the species, the background or an item', () => {
    const without = <K extends 'species' | 'backgrounds' | 'armors'>(
      key: K,
      id: string,
    ): RuleProfile => ({
      ...profile,
      [key]: profile[key].filter((entry) => entry.id !== id),
    });
    expectRefusal(makeCharacter(), 'unknown-species', 'human', without('species', 'human'));
    expectRefusal(
      makeCharacter(),
      'unknown-background',
      'soldier',
      without('backgrounds', 'soldier'),
    );
    expectRefusal(
      makeCharacter({ equipment: [worn('chain-mail')] }),
      'unknown-item',
      'chain-mail',
      without('armors', 'chain-mail'),
    );
  });

  it('is a fault of the profile, not of the character, when it has no Perception to take the passive score from', () => {
    const withoutPerception = {
      ...profile,
      skills: profile.skills.filter(({ id }) => id !== 'perception'),
    };
    expect(() => srdDerivation.derive(makeCharacter(), withoutPerception)).toThrow(MechanicsError);
    expect(() => srdDerivation.derive(makeCharacter(), withoutPerception)).toThrow(
      'The profile has no "perception" skill to work out passive Perception',
    );
  });
});

describe('what the species picked', () => {
  it('is sorted by kind', () => {
    const resolved = resolveCharacter(
      makeCharacter({
        speciesId: 'elf',
        speciesChoices: { 'elven-lineage': 'elven-lineage-drow', 'keen-senses': 'insight' },
      }),
      profile,
    );
    expect(resolved.speciesPicks).toEqual({
      lineageOptionIds: ['elven-lineage-drow'],
      skillIds: ['insight'],
      featIds: [],
    });
    const human = resolveCharacter(
      makeCharacter({ speciesChoices: { skillful: 'arcana', versatile: 'alert' } }),
      profile,
    );
    expect(human.speciesPicks).toEqual({
      lineageOptionIds: [],
      skillIds: ['arcana'],
      featIds: ['alert'],
    });
  });
});

describe('resolveCharacter', () => {
  it('finds the parts of a valid character', () => {
    const resolved = resolveCharacter(
      makeCharacter({
        classes: [classLevels('fighter', 2), classLevels('wizard', 1, { subclassId: 'evoker' })],
        equipment: [worn('chain-mail'), carried('plate-armor'), worn('shield'), worn('dagger')],
      }),
      profile,
    );
    expect(resolved.firstClass.definition.id).toBe('fighter');
    expect(resolved.classes.map(({ definition }) => definition.id)).toEqual(['fighter', 'wizard']);
    expect(resolved.totalLevel).toBe(3);
    expect(resolved.species.id).toBe('human');
    expect(resolved.background.id).toBe('soldier');
    expect(resolved.bodyArmor?.id).toBe('chain-mail');
    expect(resolved.shield?.id).toBe('shield');
  });

  it('takes every pick of a choice and the alternative to a fighting style as options', () => {
    const resolved = resolveCharacter(
      makeCharacter({
        classes: [classLevels('paladin', 2), classLevels('sorcerer', 2)],
        classFeatureChoices: {
          'paladin-fighting-style': { style: ['blessed-warrior'] },
          'sorcerer-metamagic': { metamagic: ['quickened-spell', 'seeking-spell'] },
        },
      }),
      profile,
    );
    expect(resolved.featureOptions.map(({ option }) => option.id)).toEqual([
      'blessed-warrior',
      'quickened-spell',
      'seeking-spell',
    ]);
  });

  it('has no armor or shield when none is worn', () => {
    const resolved = resolveCharacter(makeCharacter({ equipment: [carried('shield')] }), profile);
    expect(resolved.bodyArmor).toBeNull();
    expect(resolved.shield).toBeNull();
  });
});

function shieldOf(source: RuleProfile) {
  return source.armors.find(
    ({ category }) => category === 'shield',
  ) as RuleProfile['armors'][number];
}
