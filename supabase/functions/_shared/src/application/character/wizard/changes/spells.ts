// Generated from src/application/character/wizard/changes/spells.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { RuleProfile } from '../../../../domain/rules/RuleProfile.ts';
import type { WizardDraft } from '../draft.ts';
import { classSpellOptions, resolveDraft } from '../spells.ts';
import { without } from './without.ts';

export type SpellList = 'cantripIds' | 'preparedIds' | 'spellbookIds';

export const NO_SPELLS = { cantripIds: [], preparedIds: [], spellbookIds: [] } as const;

export function toggleSpell(
  draft: WizardDraft,
  list: SpellList,
  id: string,
  profile: RuleProfile,
): WizardDraft {
  const resolved = resolveDraft(draft, profile);
  const options = resolved === null ? null : classSpellOptions(resolved, profile);
  if (options === null) return draft;
  const { limits } = options;
  const held = draft.spells[list];
  if (held.includes(id)) {
    const spells = { ...draft.spells, [list]: without(held, id) };
    return {
      ...draft,
      spells:
        list === 'spellbookIds'
          ? { ...spells, preparedIds: without(spells.preparedIds, id) }
          : spells,
    };
  }
  const max =
    {
      cantripIds: limits.cantrips,
      preparedIds: limits.prepared,
      spellbookIds: limits.spellbook,
    }[list] ?? 0;
  const offered =
    list === 'cantripIds'
      ? options.cantrips
      : limits.spellbook !== null && list === 'preparedIds'
        ? options.spells.filter(({ id: spellId }) => draft.spells.spellbookIds.includes(spellId))
        : options.spells;
  if (held.length >= max || !offered.some((spell) => spell.id === id)) return draft;
  return { ...draft, spells: { ...draft.spells, [list]: [...held, id] } };
}
