// Generated from src/domain/mechanics/srd/alteredSpells.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { ownFeatureIds, type ResolvedCharacter } from './resolveCharacter.ts';

const ON_A_CANTRIP = ['agonizing-blast', 'eldritch-spear'];

/** Spells the server knows how to roll, but not as this character casts them. */
export function alteredSpellIds(resolved: ResolvedCharacter): string[] {
  const own = ownFeatureIds(resolved);
  const cantripIds = resolved.character.spells.byClass.warlock?.cantripIds;
  const unsure =
    ON_A_CANTRIP.some((id) => own.includes(id)) && !cantripIds?.includes('eldritch-blast');
  const cantrips = resolved.profile.spells
    .filter(
      ({ effect, level, classes }) =>
        effect !== undefined && unsure && level === 0 && classes.includes('warlock'),
    )
    .map(({ id }) => id);
  return own.includes('ranger-precise-hunter') ? [...cantrips, 'hunters-mark'] : cantrips;
}
