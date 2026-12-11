import { describe, expect, it } from 'vitest';
import type { Character, FeatChoices } from '../../../../src/domain/character/Character';
import {
  featChoiceIssues,
  featProficiencies,
  featSpells,
} from '../../../../src/domain/mechanics/srd/featChoices';
import { resolveCharacter } from '../../../../src/domain/mechanics/srd/resolveCharacter';
import type { RuleProfile } from '../../../../src/domain/rules/RuleProfile';
import { feat, srdProfile } from '../../character/characterFixtures';
import {
  clericInitiate,
  fighterCharacter,
  wizardCharacter,
  wizardInitiate,
} from '../../character/creationFixtures';
import { only } from '../../character/issues';

const profile = await srdProfile();

const issuesOf = (character: Character, against: RuleProfile = profile) =>
  featChoiceIssues(resolveCharacter(character, against));

const skills = (skillIds: string[], toolIds: string[] = []): FeatChoices => ({
  kind: 'proficiencies',
  skillIds,
  toolIds,
});

const initiate = (
  overrides: Partial<Extract<FeatChoices, { kind: 'spells' }>> = {},
): FeatChoices => ({
  ...(wizardInitiate as Extract<FeatChoices, { kind: 'spells' }>),
  ...overrides,
});

/** A soldier fighter whose Versatile trait gave Skilled, with what was picked for it. */
const skilled = (choices: FeatChoices | null, overrides: Partial<Character> = {}) =>
  fighterCharacter({
    speciesChoices: { skillful: 'stealth', versatile: 'skilled' },
    originFeats: { background: null, species: choices },
    ...overrides,
  });

/** A sage wizard with Magic Initiate from the background, picked as given. */
const sage = (choices: FeatChoices | null) =>
  wizardCharacter({
    originFeats: { background: choices, species: null },
  });

const withSkilled = (
  change: (spec: NonNullable<RuleProfile['feats'][number]['choices']>) => object,
) => ({
  ...profile,
  feats: profile.feats.map((entry) =>
    entry.id === 'skilled' ? { ...entry, choices: change(entry.choices as never) as never } : entry,
  ),
});

describe('the origin feats', () => {
  it('are those of the background and the species, with what each was picked', () => {
    expect(issuesOf(fighterCharacter())).toStrictEqual([]);
    expect(issuesOf(wizardCharacter())).toStrictEqual([]);
    expect(
      issuesOf(skilled(skills(['animal-handling', 'medicine', 'investigation']))),
    ).toStrictEqual([]);
  });

  it('have nothing picked for the species when it gives no feat', () => {
    const none = fighterCharacter({
      speciesChoices: { skillful: 'stealth' },
      originFeats: { background: null, species: skills([]) },
    });
    expect(issuesOf(none)).toStrictEqual(only('feat-choices-unexpected', 'species'));
    expect(issuesOf({ ...none, originFeats: { background: null, species: null } })).toStrictEqual(
      [],
    );
  });
});

describe('the choices of a feat', () => {
  it('are none for a feat with nothing to pick', () => {
    expect(
      issuesOf(
        fighterCharacter({
          originFeats: { background: skills([]), species: null },
        }),
      ),
    ).toStrictEqual(only('feat-choices-unexpected', 'savage-attacker'));
  });

  it('are made for a feat that asks for them', () => {
    expect(issuesOf(sage(null))).toStrictEqual(only('feat-choices-missing', 'magic-initiate'));
    expect(issuesOf(skilled(null))).toStrictEqual(only('feat-choices-missing', 'skilled'));
  });

  it('are of the kind the feat asks for', () => {
    expect(issuesOf(sage(skills([])))).toStrictEqual(
      only('feat-choices-mismatch', 'magic-initiate'),
    );
    expect(issuesOf(skilled(initiate()))).toStrictEqual(only('feat-choices-mismatch', 'skilled'));
  });
});

describe('the spells of a feat', () => {
  it('are of a list the feat offers, cast with an ability it offers', () => {
    expect(issuesOf(sage(initiate({ listClassId: 'cleric' })))).toStrictEqual([
      ...only('spell-not-on-class-list', 'acid-splash'),
      ...only('spell-not-on-class-list', 'prestidigitation'),
      ...only('spell-not-on-class-list', 'shield'),
    ]);
    expect(
      issuesOf(sage(initiate({ listClassId: 'bard', cantripIds: ['light', 'mage-hand'] }))),
    ).toStrictEqual([
      ...only('feat-choice-not-offered', 'bard'),
      ...only('spell-not-on-class-list', 'shield'),
    ]);
    expect(issuesOf(sage(initiate({ abilityId: 'str' })))).toStrictEqual(
      only('feat-choice-not-offered', 'str'),
    );
    for (const abilityId of ['int', 'wis', 'cha'] as const) {
      expect(issuesOf(sage(initiate({ abilityId })))).toStrictEqual([]);
    }
  });

  it('are as many as the feat says, two cantrips and one spell', () => {
    expect(issuesOf(sage(initiate({ cantripIds: ['fire-bolt'] })))).toStrictEqual(
      only('feat-choice-count-mismatch', 'cantrips', 2),
    );
    expect(
      issuesOf(sage(initiate({ cantripIds: ['fire-bolt', 'mage-hand', 'light'] }))),
    ).toStrictEqual(only('feat-choice-count-mismatch', 'cantrips', 2));
    expect(issuesOf(sage(initiate({ spellIds: [] })))).toStrictEqual(
      only('feat-choice-count-mismatch', 'spells', 1),
    );
    expect(issuesOf(sage(initiate({ spellIds: ['shield', 'magic-missile'] })))).toStrictEqual(
      only('feat-choice-count-mismatch', 'spells', 1),
    );
  });

  it('are cantrips for the cantrips and spells of level 1 for the spell, each once', () => {
    expect(issuesOf(sage(initiate({ cantripIds: ['fire-bolt', 'shield'] })))).toStrictEqual(
      only('cantrip-not-a-cantrip', 'shield'),
    );
    expect(issuesOf(sage(initiate({ spellIds: ['light'] })))).toStrictEqual(
      only('prepared-spell-is-cantrip', 'light'),
    );
    expect(issuesOf(sage(initiate({ spellIds: ['web'] })))).toStrictEqual(
      only('spell-level-too-high', 'web'),
    );
    expect(issuesOf(sage(initiate({ cantripIds: ['fire-bolt', 'fire-bolt'] })))).toStrictEqual(
      only('spell-duplicate', 'fire-bolt'),
    );
  });

  it('are of another list when the feat is taken again', () => {
    const twice = wizardCharacter({
      speciesChoices: { skillful: 'stealth', versatile: 'magic-initiate' },
      originFeats: { background: wizardInitiate, species: wizardInitiate },
    });
    expect(issuesOf(twice)).toStrictEqual(only('feat-choice-repeated', 'wizard'));
    expect(
      issuesOf({
        ...twice,
        originFeats: { background: wizardInitiate, species: clericInitiate },
      }),
    ).toStrictEqual([]);
  });

  it('are counted with those of a feat taken with a level', () => {
    const taken = {
      ...sage(wizardInitiate),
      feats: [feat('magic-initiate', { choices: wizardInitiate })],
    };
    expect(issuesOf(taken)).toStrictEqual(only('feat-choice-repeated', 'wizard'));
  });
});

describe('the proficiencies of a feat', () => {
  const free = ['animal-handling', 'medicine', 'investigation'];

  it('are as many as the feat says, skills and tools together', () => {
    expect(issuesOf(skilled(skills(['medicine', 'investigation'])))).toStrictEqual(
      only('feat-choice-count-mismatch', 'proficiencies', 3),
    );
    expect(issuesOf(skilled(skills([...free, 'history'])))).toStrictEqual(
      only('feat-choice-count-mismatch', 'proficiencies', 3),
    );
    expect(issuesOf(skilled(skills(['medicine', 'investigation'], ['lute'])))).toStrictEqual([]);
    expect(issuesOf(skilled(skills([], ['lute', 'flute', 'drum'])))).toStrictEqual([]);
  });

  it('are skills the profile has, and tools of the category the feat names', () => {
    expect(issuesOf(skilled(skills(['medicine', 'investigation'], ['rope'])))).toStrictEqual(
      only('tool-not-offered', 'rope'),
    );
    expect(issuesOf(skilled(skills(['medicine', 'investigation'], ['greatsword'])))).toStrictEqual(
      only('tool-not-offered', 'greatsword'),
    );
  });

  it('are skills only when the feat allows them, and tools only when it names a category', () => {
    const noSkills = withSkilled((spec) => ({ ...spec, skills: false }));
    expect(
      issuesOf(skilled(skills(['medicine', 'investigation'], ['lute'])), noSkills),
    ).toStrictEqual([
      ...only('skill-not-offered', 'medicine'),
      ...only('skill-not-offered', 'investigation'),
    ]);
    const noTools = withSkilled((spec) => ({ ...spec, toolCategoryId: null }));
    expect(
      issuesOf(skilled(skills(['medicine', 'investigation'], ['lute'])), noTools),
    ).toStrictEqual(only('tool-not-offered', 'lute'));
    expect(issuesOf(skilled(skills(free)), noTools)).toStrictEqual([]);
  });

  it('are redundant, but allowed, when they repeat or the character has them already', () => {
    expect(issuesOf(skilled(skills(['medicine', 'medicine', 'investigation'])))).toStrictEqual(
      only('skill-redundant', 'medicine'),
    );
    expect(issuesOf(skilled(skills(['athletics', 'medicine', 'investigation'])))).toStrictEqual(
      only('skill-redundant', 'athletics'),
    );
    expect(issuesOf(skilled(skills(['stealth', 'medicine', 'investigation'])))).toStrictEqual(
      only('skill-redundant', 'stealth'),
    );
    expect(issuesOf(skilled(skills(['medicine', 'investigation'], ['lute'])))).toStrictEqual([]);
    expect(issuesOf(skilled(skills(['medicine'], ['lute', 'lute'])))).toStrictEqual(
      only('tool-redundant', 'lute'),
    );
    const held = skilled(skills(['medicine', 'investigation'], ['lute']), {
      proficiencies: { ...fighterCharacter().proficiencies, toolIds: ['dice', 'lute'] },
    });
    expect(issuesOf(held)).toStrictEqual(only('tool-redundant', 'lute'));
  });

  it('are redundant with the fixed tool of the background', () => {
    const scribe = {
      ...wizardCharacter(),
      speciesChoices: { skillful: 'stealth', versatile: 'skilled' },
      originFeats: {
        background: wizardInitiate,
        species: skills(['medicine'], ['calligraphers-supplies', 'dice']),
      },
    };
    expect(issuesOf(scribe)).toStrictEqual([
      ...only('skill-redundant', 'medicine'),
      ...only('tool-redundant', 'calligraphers-supplies'),
    ]);
  });

  it('are redundant with those another feat gave, in order', () => {
    const twice = fighterCharacter({
      speciesChoices: { skillful: 'stealth', versatile: 'skilled' },
      originFeats: { background: null, species: skills(free) },
      feats: [feat('skilled', { choices: skills(['animal-handling', 'arcana', 'nature']) })],
    });
    expect(issuesOf(twice)).toStrictEqual(only('skill-redundant', 'animal-handling'));
  });
});

describe('the tools of the feats', () => {
  const two = ['animal-handling', 'medicine'];

  it('are redundant with the tool of a category the background gave', () => {
    expect(issuesOf(skilled(skills(two, ['dice'])))).toStrictEqual(only('tool-redundant', 'dice'));
    expect(issuesOf(skilled(skills(two, ['playing-cards'])))).toStrictEqual([]);
  });

  it('are redundant with those another feat picked', () => {
    const twice = fighterCharacter({
      speciesChoices: { skillful: 'stealth', versatile: 'skilled' },
      originFeats: { background: null, species: skills(two, ['thieves-tools']) },
      feats: [feat('skilled', { choices: skills(['arcana', 'nature'], ['thieves-tools']) })],
    });
    expect(issuesOf(twice)).toStrictEqual(only('tool-redundant', 'thieves-tools'));
  });
});

describe('what the feats gave', () => {
  const character = skilled(skills(['animal-handling', 'medicine'], ['dice']), {
    feats: [feat('magic-initiate', { choices: initiate({ listClassId: 'druid' }) })],
  });

  it('are the proficiencies and the spells they were picked, of every feat', () => {
    const resolved = resolveCharacter(character, profile);
    expect(featProficiencies(resolved)).toStrictEqual({
      skillIds: ['animal-handling', 'medicine'],
      toolIds: ['dice'],
    });
    expect(featSpells(resolved)).toStrictEqual([
      { featId: 'magic-initiate', choices: initiate({ listClassId: 'druid' }) },
    ]);
  });

  it('are none for a character with nothing picked', () => {
    const resolved = resolveCharacter(fighterCharacter(), profile);
    expect(featProficiencies(resolved)).toStrictEqual({ skillIds: [], toolIds: [] });
    expect(featSpells(resolved)).toStrictEqual([]);
  });
});
