import { describe, expect, it } from 'vitest';
import type { Character } from '../../../../src/domain/character/Character';
import { cantripRedundancyIssues } from '../../../../src/domain/mechanics/srd/creationRedundancy';
import { resolveCharacter } from '../../../../src/domain/mechanics/srd/resolveCharacter';
import type { RuleProfile } from '../../../../src/domain/rules/RuleProfile';
import { classLevels, makeCharacter, srdProfile } from '../../character/characterFixtures';
import { spellsOf } from '../../character/spells';

const profile: RuleProfile = await srdProfile();

const subjects = (overrides: Partial<Character>) =>
  cantripRedundancyIssues(resolveCharacter(makeCharacter(overrides), profile));

const drowWizard = (cantripIds: string[]): Partial<Character> => ({
  speciesId: 'elf',
  speciesChoices: { 'elven-lineage': 'elven-lineage-drow' },
  classes: [classLevels('wizard', 1)],
  spells: spellsOf({ wizard: { cantripIds } }),
});

describe('the cantrips taken twice', () => {
  it('warns of a cantrip the lineage gives and the class takes again', () => {
    expect(subjects(drowWizard(['dancing-lights', 'light']))).toEqual([
      { code: 'cantrip-redundant', subject: 'dancing-lights', severity: 'warning' },
    ]);
  });

  it('does not count the cantrips of the lineages that were not picked', () => {
    expect(subjects(drowWizard(['prestidigitation', 'druidcraft']))).toEqual([]);
  });

  it('does not count a cantrip that only another cantrip has in common', () => {
    expect(subjects(drowWizard(['light', 'mage-hand']))).toEqual([]);
  });

  it('does not count a spell of the lineage that is not a cantrip', () => {
    expect(subjects(drowWizard(['faerie-fire']))).toEqual([]);
  });

  it('is silent when nothing is repeated', () => {
    expect(subjects({})).toEqual([]);
  });
});
