import { describe, expect, it } from 'vitest';
import type { Character } from '../../../src/domain/character/Character';
import { deriveStats } from '../../../src/domain/character/deriveStats';
import type { SheetLayout } from '../../../src/domain/mechanics/SheetLayout';
import type { RuleProfile } from '../../../src/domain/rules/RuleProfile';
import { deepFreeze } from './contractHelpers';

/** What any sheet layout must satisfy, whatever blocks it chooses. */
export function describeSheetLayout(
  name: string,
  layout: SheetLayout,
  { profile, characters }: { profile: RuleProfile; characters: readonly Character[] },
): void {
  describe(`${name} fulfils the sheet layout contract`, () => {
    it('lists each block once', () => {
      for (const character of characters) {
        const blocks = layout.blocks(deriveStats(character, profile));
        expect(new Set(blocks).size).toBe(blocks.length);
      }
    });

    it('is deterministic and leaves the stats untouched', () => {
      for (const character of characters) {
        const stats = deriveStats(character, profile);
        const before = structuredClone(stats);
        const first = layout.blocks(deepFreeze(stats));
        expect(stats).toEqual(before);
        expect(layout.blocks(structuredClone(stats))).toEqual(first);
      }
    });

    it('works out the facts of a sheet without touching the character or the stats', () => {
      for (const character of characters) {
        const stats = deriveStats(character, profile);
        const before = structuredClone({ character, stats });
        const first = layout.facts(
          deepFreeze(structuredClone(character)),
          profile,
          deepFreeze(structuredClone(stats)),
        );
        expect({ character, stats }).toEqual(before);
        expect(layout.facts(structuredClone(character), profile, structuredClone(stats))).toEqual(
          first,
        );
      }
    });

    it('lists each source of features and of spells once', () => {
      for (const character of characters) {
        const facts = layout.facts(character, profile, deriveStats(character, profile));
        const features = facts.featureGroups.map(({ id }) => id);
        const spells = facts.spellSources.map(({ id }) => id);
        expect(new Set(features).size).toBe(features.length);
        expect(new Set(spells).size).toBe(spells.length);
        for (const { features: group } of facts.featureGroups)
          expect(group.length).toBeGreaterThan(0);
      }
    });
  });
}
