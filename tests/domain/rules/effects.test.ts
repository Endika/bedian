import { describe, expect, it } from 'vitest';
import { loadSrdLayer } from '../../../src/content/srd-5.2';
import { ProfileError } from '../../../src/domain/rules/ProfileError';
import type { Effect } from '../../../src/domain/rules/RuleProfile';
import { type ProfileLayer, resolveProfile } from '../../../src/domain/rules/resolveProfile';

const srd = await loadSrdLayer();

const resolveWith = (id: string, effects: readonly Effect[]) =>
  resolveProfile([srd, { effects: [{ id, effects }] }]);

const hp: Effect = { kind: 'max-hp', perLevel: 1, scope: 'character' };
const perClassLevel: Effect = { kind: 'max-hp', perLevel: 1, scope: 'class' };

describe('the effects of a resolved profile', () => {
  it.each([
    ['a class feature', 'barbarian-rage'],
    ['a subclass feature', 'berserker-frenzy'],
    ['an option of a feature', 'protector'],
    ['a species trait', 'trance'],
    ['a lineage option', 'elven-lineage-drow'],
    ['a feat', 'grappler'],
  ])('accepts effects of %s', (_name, id) => {
    expect(resolveWith(id, [hp]).effects.find((entry) => entry.id === id)?.effects).toEqual([hp]);
  });

  it.each(['rage', 'elf', 'barbarian', 'order', 'berserker'])(
    'refuses the effects of "%s", which is no source',
    (id) => {
      expect(() => resolveWith(id, [hp])).toThrow(ProfileError);
      expect(() => resolveWith(id, [hp])).toThrow(
        `effects of "${id}" belong to no class feature, option, trait, lineage option or feat`,
      );
    },
  );

  it('refuses a house layer that removes a feat and leaves its effects', () => {
    const effects: ProfileLayer = { effects: [{ id: 'grappler', effects: [hp] }] };
    const removal: ProfileLayer = { feats: [{ id: 'grappler', remove: true }] };
    expect(() => resolveProfile([srd, effects, removal])).toThrow(
      'effects of "grappler" belong to no',
    );
    expect(() =>
      resolveProfile([srd, effects, { ...removal, effects: [{ id: 'grappler', remove: true }] }]),
    ).not.toThrow();
  });

  it('lets scope class sit on a feature or an option of a class only', () => {
    expect(() => resolveWith('barbarian-rage', [perClassLevel])).not.toThrow();
    expect(() => resolveWith('protector', [perClassLevel])).not.toThrow();
    for (const id of ['trance', 'elven-lineage-drow', 'alert']) {
      expect(() => resolveWith(id, [hp, perClassLevel])).toThrow(
        `effects of "${id}" count class levels but it is not a class feature`,
      );
    }
  });

  it('wants the class table column of a speed effect to be the column of its class', () => {
    const column = (progressionId: string): Effect => ({
      kind: 'speed-column',
      progressionId,
      unless: 'armor',
    });
    expect(() =>
      resolveWith('monk-unarmored-movement', [column('unarmored-movement')]),
    ).not.toThrow();
    expect(() => resolveWith('monk-unarmored-movement', [column('rages')])).toThrow(
      'effects of "monk-unarmored-movement" use the class table column "rages", which its class lacks',
    );
    expect(() => resolveWith('barbarian-rage', [column('unarmored-movement')])).toThrow(
      'use the class table column "unarmored-movement"',
    );
    expect(() => resolveWith('trance', [column('unarmored-movement')])).toThrow(
      'use the class table column "unarmored-movement"',
    );
  });

  it('refuses a bonus to a skill the profile lacks, and accepts one it has', () => {
    const bonus = (skillIds: string[]): Effect => ({
      kind: 'skill-bonus',
      skillIds,
      ability: 'wis',
      minimum: 1,
    });
    expect(() => resolveWith('thaumaturge', [bonus(['arcana'])])).not.toThrow();
    expect(() => resolveWith('thaumaturge', [bonus(['arcana', 'juggling'])])).toThrow(
      'effects of "thaumaturge" references unknown skill "juggling"',
    );
  });

  it('refuses an ability increase of an ability the profile lacks', () => {
    const increase = (abilities: string[]) =>
      ({ kind: 'ability-increase', abilities, value: 1, max: 20 }) as Effect;
    expect(() => resolveWith('alert', [increase(['str'])])).not.toThrow();
    expect(() => resolveWith('alert', [increase(['str', 'luck'])])).toThrow(
      'effects of "alert" references unknown ability "luck"',
    );
  });

  it('counts class levels only for the scope of a hit point effect', () => {
    const speed = { kind: 'speed', addMetres: 1, unless: 'armor', scope: 'class' } as Effect;
    expect(() => resolveWith('alert', [speed])).not.toThrow();
  });
});
