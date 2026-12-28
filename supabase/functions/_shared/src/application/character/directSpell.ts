// Generated from src/application/character/directSpell.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Character } from '../../domain/character/Character.ts';
import type { AbilityStats } from '../../domain/character/DerivedStats.ts';
import type { DirectSpell } from '../../domain/character/DirectSpell.ts';
import { deriveStats } from '../../domain/character/deriveStats.ts';
import type { SheetSpellSource } from '../../domain/mechanics/SheetLayout.ts';
import type { RuleProfile, Spell, SpellEffect } from '../../domain/rules/RuleProfile.ts';
import { spellPower } from '../../domain/rules/spellPower.ts';
import { type CastRefusal, castSpell, factsOf, readySpells } from './castSpell.ts';

/** `not_direct`: the server does not roll it, or not as this character casts it. */
export type DirectRefusal = CastRefusal | 'not_direct';

type Direct = Spell & { readonly effect: SpellEffect };

/** The best of those that give it. */
const castingOf = (sources: readonly SheetSpellSource[], spellId: string) =>
  sources
    .filter(({ cantripIds, preparedIds, grantedIds }) =>
      [...cantripIds, ...preparedIds, ...grantedIds].includes(spellId),
    )
    .flatMap((source) => source.casting ?? [])
    .sort((a, b) => b.attackBonus - a.attackBonus)[0];

/** The spells it has ready that the server rolls whole, as this character casts them. */
export function directSpells(character: Character, profile: RuleProfile): Direct[] {
  const { alteredSpellIds, spellSources } = factsOf(character, profile);
  return readySpells(character, profile).filter(
    (spell): spell is Direct =>
      spell.effect !== undefined &&
      !alteredSpellIds.includes(spell.id) &&
      castingOf(spellSources, spell.id) !== undefined,
  );
}

export function directSpell(
  character: Character,
  profile: RuleProfile,
  { spellId, level }: { readonly spellId: string; readonly level?: number | undefined },
):
  | { readonly ok: true; readonly spell: DirectSpell }
  | { readonly ok: false; readonly code: DirectRefusal } {
  const refused = (code: DirectRefusal) => ({ ok: false, code }) as const;
  if (!readySpells(character, profile).some(({ id }) => id === spellId)) {
    return refused('spell_not_ready');
  }
  const spell = directSpells(character, profile).find(({ id }) => id === spellId);
  if (spell === undefined) return refused('not_direct');
  const { effect, name, castingTime } = spell;
  const stats = deriveStats(character, profile);
  if (stats.spellcastingBlocked) return refused('armor_blocks');
  const cast = spell.level === 0 ? null : castSpell(character, profile, { spellId, level });
  if (cast?.ok === false) return refused(cast.code);
  const { abilityId, attackBonus, saveDc } = castingOf(
    factsOf(character, profile).spellSources,
    spellId,
  ) as NonNullable<SheetSpellSource['casting']>;
  const { modifier } = stats.abilities.find(({ id }) => id === abilityId) as AbilityStats;
  return {
    ok: true,
    spell: {
      id: spellId,
      name,
      economy: castingTime === 'Acción adicional' ? 'bonus' : 'action',
      effect,
      ...spellPower(spell, effect, {
        characterLevel: stats.totalLevel,
        slotLevel: cast?.line.amount ?? 0,
      }),
      attackBonus,
      saveDc,
      modifier,
      ...(cast && { line: cast.line }),
      ...(cast?.slot && { slot: cast.slot }),
    },
  };
}
