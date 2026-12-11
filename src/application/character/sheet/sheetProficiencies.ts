import type { SheetFacts } from '../../../domain/mechanics/SheetLayout';
import type { ArmorCategory, RuleProfile, WeaponCategory } from '../../../domain/rules/RuleProfile';
import { nameOf } from '../../compendium/format';
import { catalogueOf } from '../wizard/catalogue';

export interface SheetProficiency {
  readonly label: string;
  readonly values: readonly string[];
}

const ARMOR_TRAINING: readonly (readonly [ArmorCategory, string])[] = [
  ['light', 'Armaduras ligeras'],
  ['medium', 'Armaduras medias'],
  ['heavy', 'Armaduras pesadas'],
  ['shield', 'Escudos'],
];

const WEAPON_TRAINING: readonly (readonly [WeaponCategory, string])[] = [
  ['simple', 'Armas sencillas'],
  ['martial', 'Armas marciales'],
];

/** The training of the character, without the groups it has nothing in. */
export function proficiencyRows(
  training: SheetFacts['training'],
  profile: RuleProfile,
): SheetProficiency[] {
  const catalogue = catalogueOf(profile);
  const rows: SheetProficiency[] = [
    {
      label: 'Armaduras',
      values: ARMOR_TRAINING.filter(([category]) =>
        training.armorCategories.includes(category),
      ).map(([, name]) => name),
    },
    {
      label: 'Armas',
      values: [
        ...WEAPON_TRAINING.filter(([category]) => training.weaponCategories.includes(category)).map(
          ([, name]) => name,
        ),
        ...training.weaponIds.map((id) => nameOf(profile.weapons, id)),
      ],
    },
    { label: 'Herramientas', values: training.toolIds.map((id) => nameOf(catalogue, id)) },
    { label: 'Idiomas', values: training.languageIds.map((id) => nameOf(profile.languages, id)) },
  ];
  return rows.filter(({ values }) => values.length > 0);
}
