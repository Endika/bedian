// Generated from src/domain/mechanics/srd/creationRedundancy.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { type ValidationIssue, warning } from '../../character/ValidationIssue.ts';
import type { ResolvedCharacter } from './resolveCharacter.ts';

function speciesCantrips({ species, speciesPicks, profile }: ResolvedCharacter): string[] {
  const lineages = species.choices.flatMap((choice) =>
    choice.kind === 'lineage'
      ? choice.options.filter(({ id }) => speciesPicks.lineageOptionIds.includes(id))
      : [],
  );
  const granted = [...species.spells, ...lineages.flatMap(({ spells }) => spells)];
  return granted
    .map(({ spellId }) => spellId)
    .filter((id) => profile.spells.some((spell) => spell.id === id && spell.level === 0));
}

/** Knowing a cantrip again (species, class, origin feats) gains nothing: a warning. */
export function cantripRedundancyIssues(resolved: ResolvedCharacter): ValidationIssue[] {
  const { character } = resolved;
  const known = new Set(speciesCantrips(resolved));
  const featCantrips = (picks: (typeof character.originFeats)['background']): readonly string[] =>
    picks !== null && picks.kind === 'spells' ? picks.cantripIds : [];
  const sources = [
    Object.values(character.spells.byClass).flatMap(({ cantripIds }) => cantripIds),
    featCantrips(character.originFeats.background),
    featCantrips(character.originFeats.species),
  ];
  return sources.flatMap((ids) => {
    const again = ids.filter((id) => known.has(id));
    for (const id of ids) known.add(id);
    return again.map((id) => warning('cantrip-redundant', id));
  });
}
