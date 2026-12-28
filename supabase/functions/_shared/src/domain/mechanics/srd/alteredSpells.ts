// Generated from src/domain/mechanics/srd/alteredSpells.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { ownFeatureIds, type ResolvedCharacter } from './resolveCharacter.ts';

const ON_A_CANTRIP = ['agonizing-blast', 'eldritch-spear'];

/** Spells the server knows how to roll, but not as this character casts them. */
export function alteredSpellIds(resolved: ResolvedCharacter): string[] {
  const own = ownFeatureIds(resolved);
  // Its difficulty, its advantage and the metamagic are not the server's yet.
  const innate = own.includes('sorcerer-innate-sorcery');
  const cantripIds = resolved.character.spells.byClass.warlock?.cantripIds;
  const unsure =
    ON_A_CANTRIP.some((id) => own.includes(id)) && !cantripIds?.includes('eldritch-blast');
  return resolved.profile.spells
    .filter(
      ({ effect, level, classes }) =>
        effect !== undefined && (innate || (unsure && level === 0 && classes.includes('warlock'))),
    )
    .map(({ id }) => id);
}
