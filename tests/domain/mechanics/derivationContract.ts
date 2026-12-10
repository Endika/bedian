import { describe, expect, it } from 'vitest';
import type { Character } from '../../../src/domain/character/Character';
import {
  CharacterRulesError,
  type CharacterRulesReason,
} from '../../../src/domain/character/CharacterRulesError';
import type { DerivationPolicy } from '../../../src/domain/mechanics/DerivationPolicy';
import type { RuleProfile } from '../../../src/domain/rules/RuleProfile';

export interface DerivationContractCases {
  readonly profile: RuleProfile;
  /** Characters the profile can work out. */
  readonly valid: readonly Character[];
  /** Characters that use something the profile lacks, with the reason the policy must give. */
  readonly refused: readonly {
    readonly character: Character;
    readonly reason: CharacterRulesReason;
  }[];
}

function references(value: unknown, found = new Set<object>()): Set<object> {
  if (typeof value === 'object' && value !== null && !found.has(value)) {
    found.add(value);
    for (const inner of Object.values(value)) {
      references(inner, found);
    }
  }
  return found;
}

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const inner of Object.values(value)) {
      deepFreeze(inner);
    }
  }
  return value;
}

/** What any derivation policy must satisfy, whatever rules it implements. */
export function describeDerivationPolicy(
  name: string,
  policy: DerivationPolicy,
  { profile, valid, refused }: DerivationContractCases,
): void {
  describe(`${name} fulfils the derivation contract`, () => {
    it('never throws on a character the profile can work out', () => {
      for (const character of valid) {
        expect(() => policy.derive(character, profile)).not.toThrow();
      }
    });

    it('is deterministic', () => {
      for (const character of valid) {
        expect(policy.derive(character, profile)).toEqual(policy.derive(character, profile));
      }
    });

    it('is pure: it leaves its inputs untouched and needs nothing but them', () => {
      for (const character of valid) {
        const before = structuredClone({ character, profile });
        const frozenCharacter = deepFreeze(structuredClone(character));
        const first = policy.derive(frozenCharacter, profile);
        expect(character).toEqual(before.character);
        expect(profile).toEqual(before.profile);
        expect(policy.derive(structuredClone(character), structuredClone(profile))).toEqual(first);
      }
    });

    it('gives a result that shares no object, at any depth, with another result, the profile or the character', () => {
      for (const character of valid) {
        const first = references(policy.derive(character, profile));
        const others = new Set([
          ...references(policy.derive(character, profile)),
          ...references(profile),
          ...references(character),
        ]);
        expect([...first].filter((object) => others.has(object))).toEqual([]);
      }
    });

    it('refuses what the profile lacks with a CharacterRulesError and its reason', () => {
      for (const { character, reason } of refused) {
        let caught: unknown;
        try {
          policy.derive(character, profile);
        } catch (error) {
          caught = error;
        }
        expect(caught).toBeInstanceOf(CharacterRulesError);
        expect((caught as CharacterRulesError).reason).toBe(reason);
      }
    });
  });
}
