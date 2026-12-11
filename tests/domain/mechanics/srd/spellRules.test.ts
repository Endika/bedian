import { describe, expect, it } from 'vitest';
import type { SpellLimits } from '../../../../src/domain/character/Advancement';
import { listProblems, spellIssues } from '../../../../src/domain/mechanics/srd/spellRules';
import { srdProfile } from '../../character/characterFixtures';
import { only } from '../../character/issues';
import { noSpells, spellsOf } from '../../character/spells';

const profile = await srdProfile();

describe('the problems of a list of spells', () => {
  it('names a spell once for each fault, however many times it is listed', () => {
    expect(
      listProblems(
        ['fire-bolt', 'fire-bolt'],
        { listClassId: 'cleric', maxLevel: 0, cantrips: true },
        profile,
      ),
    ).toStrictEqual([
      ...only('spell-duplicate', 'fire-bolt'),
      ...only('spell-not-on-class-list', 'fire-bolt'),
    ]);
  });

  it('does not look at the level of a list of cantrips', () => {
    expect(
      listProblems(['light'], { listClassId: 'cleric', maxLevel: 0, cantrips: true }, profile),
    ).toStrictEqual([]);
    expect(
      listProblems(['bless'], { listClassId: 'cleric', maxLevel: 0, cantrips: false }, profile),
    ).toStrictEqual(only('spell-level-too-high', 'bless'));
    expect(
      listProblems(['bless'], { listClassId: 'cleric', maxLevel: 1, cantrips: false }, profile),
    ).toStrictEqual([]);
  });
});

describe('the spells of a character against the limits', () => {
  const limits = (overrides: Partial<SpellLimits>): SpellLimits => ({
    classes: [],
    bonusCantrips: [],
    ...overrides,
  });

  it('are none for a class with nothing to cast yet and nothing recorded', () => {
    expect(
      spellIssues(
        noSpells,
        limits({
          classes: [
            { classId: 'paladin', cantrips: 0, prepared: 0, maxSpellLevel: 1, spellbook: null },
          ],
        }),
        profile,
      ),
    ).toStrictEqual([]);
  });

  it('keep the cantrips of each source apart', () => {
    const bonus = limits({
      bonusCantrips: [
        { sourceId: 'blessed-warrior', listClassId: 'cleric', count: 2 },
        { sourceId: 'druidic-warrior', listClassId: 'druid', count: 2 },
      ],
    });
    expect(
      spellIssues(
        spellsOf(
          {},
          {
            'blessed-warrior': ['guidance', 'light'],
            'druidic-warrior': ['druidcraft', 'message'],
          },
        ),
        bonus,
        profile,
      ),
    ).toStrictEqual([]);
    expect(
      spellIssues(spellsOf({}, { 'blessed-warrior': ['guidance', 'light'] }), bonus, profile),
    ).toStrictEqual(only('bonus-cantrip-count-mismatch', 'druidic-warrior', 2));
  });
});
