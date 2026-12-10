import type { ProfileLayer } from '../../domain/rules/resolveProfile';

type Json = { readonly default: unknown };

const part = <K extends keyof ProfileLayer>(module: Json): Pick<ProfileLayer, K> =>
  module.default as Pick<ProfileLayer, K>;

const collection = <K extends keyof ProfileLayer>(key: K, module: Json): Pick<ProfileLayer, K> =>
  ({ [key]: module.default }) as Pick<ProfileLayer, K>;

/**
 * The SRD 5.2 base layer, in Spanish. The data is imported lazily so it stays
 * out of the initial bundle. Classes and spells arrive with their own tasks, so
 * the layer is not a resolvable profile on its own yet.
 */
export async function loadSrdLayer(): Promise<ProfileLayer> {
  const [
    profile,
    xp,
    equipment,
    abilities,
    skills,
    languages,
    currencies,
    species,
    backgrounds,
    feats,
  ] = await Promise.all([
    import('./profile.json'),
    import('./xp.json'),
    import('./equipment.json'),
    import('./abilities.json'),
    import('./skills.json'),
    import('./languages.json'),
    import('./currencies.json'),
    import('./species.json'),
    import('./backgrounds.json'),
    import('./feats.json'),
  ]);
  return {
    ...part<'id' | 'name' | 'baseCurrencyId' | 'maxLevel'>(profile),
    ...part<'xpByLevel' | 'proficiencyBonusByLevel'>(xp),
    ...part<
      'items' | 'itemCategories' | 'weapons' | 'armors' | 'weaponProperties' | 'weaponMasteries'
    >(equipment),
    ...collection('abilities', abilities),
    ...collection('skills', skills),
    ...collection('languages', languages),
    ...collection('currencies', currencies),
    ...collection('species', species),
    ...collection('backgrounds', backgrounds),
    ...collection('feats', feats),
    classes: [],
    spells: [],
  };
}
