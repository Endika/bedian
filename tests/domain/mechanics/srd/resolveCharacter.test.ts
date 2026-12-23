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
      'a feat of another category than the choice asks for',
      { speciesChoices: { versatile: 'grappler' } },
      'unknown-species-choice',
      'versatile:grappler',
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
      'a choice the feature does not have',
      {
        classes: [classLevels('cleric', 1)],
        classFeatureChoices: { 'cleric-divine-order': { rank: ['protector'] } },
      },
      'unknown-class-feature-choice',
      'cleric-divine-order.rank:protector',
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
      'a feature of a subclass that was not picked',
      {
        classes: [classLevels('sorcerer', 3)],
        classFeatureChoices: { 'draconic-sorcery-draconic-resilience': { x: ['y'] } },
      },
      'unknown-class-feature-choice',
      'draconic-sorcery-draconic-resilience',
    ],
    [
      'an unknown language',
      { proficiencies: proficiencies({ languageIds: ['common', 'klingon'] }) },
      'unknown-language',
      'klingon',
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
      'an unknown known spell',
      { spells: spellsOf({ wizard: { cantripIds: ['wish-2'] } }) },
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

  it.each([-1])('is refused for a class level of %s', (level) => {
    expectRefusal(
      makeCharacter({ classes: [classLevels('fighter', level)] }),
      'invalid-level',
      String(level),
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
});

function shieldOf(source: RuleProfile) {
  return source.armors.find(
    ({ category }) => category === 'shield',
  ) as RuleProfile['armors'][number];
}
