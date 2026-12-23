import { describe, expect, it } from 'vitest';
import { proficiencyRows } from '../../../../src/application/character/sheet/sheetProficiencies';
import type { SheetFacts } from '../../../../src/domain/mechanics/SheetLayout';
import { sharedProfile } from '../../../fakes/fakeProfiles';

const profile = await sharedProfile();

const none: SheetFacts['training'] = {
  armorCategories: [],
  weaponCategories: [],
  weaponIds: [],
  toolIds: [],
  languageIds: [],
};

describe('proficiencyRows', () => {
  it('has no rows for a character trained in nothing', () => {
    expect(proficiencyRows(none, profile)).toStrictEqual([]);
  });

  it('leaves out the categories the character is not trained in', () => {
    expect(
      proficiencyRows(
        { ...none, armorCategories: ['medium'], weaponCategories: ['martial'] },
        profile,
      ),
    ).toStrictEqual([
      { label: 'Armaduras', values: ['Armaduras medias'] },
      { label: 'Armas', values: ['Armas marciales'] },
    ]);
  });

  it('lists single weapons after the categories, and tools and languages by name', () => {
    expect(
      proficiencyRows(
        {
          ...none,
          weaponCategories: ['simple'],
          weaponIds: ['rapier', 'whip'],
          toolIds: ['thieves-tools', 'dice'],
          languageIds: ['common', 'elvish'],
        },
        profile,
      ),
    ).toStrictEqual([
      { label: 'Armas', values: ['Armas sencillas', 'Estoque', 'Látigo'] },
      { label: 'Herramientas', values: ['Herramientas de ladrón', 'Dados'] },
      { label: 'Idiomas', values: ['Común', 'Elfo'] },
    ]);
  });
});
