import { describe, expect, it } from 'vitest';
import type { LevelUpChoice } from '../../../src/domain/character/Advancement';
import type { Character } from '../../../src/domain/character/Character';
import {
  CharacterRulesError,
  type CharacterRulesReason,
} from '../../../src/domain/character/CharacterRulesError';
import type { AdvancementPolicy } from '../../../src/domain/mechanics/AdvancementPolicy';
import type { RuleProfile } from '../../../src/domain/rules/RuleProfile';
import { deepFreeze } from './contractHelpers';

export interface AdvancementContractCases {
  readonly profile: RuleProfile;
  /** Drafts the profile can work out, valid or not. */
  readonly drafts: readonly Character[];
  /** Drafts that use something the profile lacks, with the reason the issue must carry. */
  readonly unresolvableDrafts: readonly {
    readonly draft: Character;
    readonly reason: CharacterRulesReason;
    readonly subject: string;
  }[];
  /** Characters the profile can work out, whether or not they can take a level. */
  readonly characters: readonly Character[];
  /** Choices for a character the profile can work out, valid or not. */
  readonly choices: readonly { readonly character: Character; readonly choice: LevelUpChoice }[];
  /** Characters that use something the profile lacks, with the reason the policy must give. */
  readonly refusedCharacters: readonly {
    readonly character: Character;
    readonly reason: CharacterRulesReason;
  }[];
}

/** What any advancement policy must satisfy, whatever rules it implements. */
export function describeAdvancementPolicy(
  name: string,
  policy: AdvancementPolicy,
  cases: AdvancementContractCases,
): void {
  const { profile, drafts, unresolvableDrafts, characters, choices, refusedCharacters } = cases;
  const everything = () => [
    ...drafts.map((draft) => () => policy.validateCreation(draft, profile)),
    ...characters.map((character) => () => policy.levelUpOptions(character, profile)),
    ...choices.map(
      ({ character, choice }) =>
        () =>
          policy.applyLevelUp(character, choice, profile),
    ),
  ];

  describe(`${name} fulfils the advancement contract`, () => {
    it('never throws on what the profile can work out: it reports issues', () => {
      for (const run of everything()) {
        expect(run).not.toThrow();
      }
    });

    it('reports a draft that uses what the profile lacks as an issue with the reason, not as an exception', () => {
      for (const { draft, reason, subject } of unresolvableDrafts) {
        expect(policy.validateCreation(draft, profile)).toStrictEqual([
          { code: reason, subject, severity: 'error' },
        ]);
      }
    });

    it('is deterministic', () => {
      for (const run of everything()) {
        expect(run()).toEqual(run());
      }
    });

    it('is pure: it leaves its inputs untouched, frozen or not', () => {
      const before = structuredClone({ drafts, characters, choices, profile });
      const frozen = deepFreeze(structuredClone({ drafts, characters, choices }));
      for (const draft of frozen.drafts) {
        policy.validateCreation(draft, profile);
      }
      for (const character of frozen.characters) {
        policy.levelUpOptions(character, profile);
      }
      for (const { character, choice } of frozen.choices) {
        policy.applyLevelUp(character, choice, profile);
      }
      expect({ drafts, characters, choices, profile }).toEqual(before);
    });

    it('gives a new character, never the one it was given', () => {
      for (const { character, choice } of choices) {
        const result = policy.applyLevelUp(character, choice, profile);
        if (result.ok) {
          expect(result.character).not.toBe(character);
        }
      }
    });

    it('refuses a character that uses what the profile lacks with a CharacterRulesError and its reason', () => {
      for (const { character, reason } of refusedCharacters) {
        for (const run of [
          () => policy.levelUpOptions(character, profile),
          () => policy.applyLevelUp(character, choices[0]?.choice as LevelUpChoice, profile),
        ]) {
          let caught: unknown;
          try {
            run();
          } catch (error) {
            caught = error;
          }
          expect(caught).toBeInstanceOf(CharacterRulesError);
          expect((caught as CharacterRulesError).reason).toBe(reason);
        }
      }
    });
  });
}
