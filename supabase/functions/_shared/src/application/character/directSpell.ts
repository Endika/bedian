// Generated from src/application/character/directSpell.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Character } from '../../domain/character/Character.ts';
import type { AbilityStats } from '../../domain/character/DerivedStats.ts';
import type { DirectSpell } from '../../domain/character/DirectSpell.ts';
import { deriveStats } from '../../domain/character/deriveStats.ts';
import { mostOf, plusDamage } from '../../domain/dice/plainDamage.ts';
import type { SheetSpellSource, SpellBoost } from '../../domain/mechanics/SheetLayout.ts';
import type { RuleProfile, Spell, SpellEffect } from '../../domain/rules/RuleProfile.ts';
import { type SpellPower, spellPower } from '../../domain/rules/spellPower.ts';
import { type CastRefusal, castSpell, factsOf, readySpells } from './castSpell.ts';
import { type ShapeRefusal, withMetamagic } from './metamagic.ts';

/** `not_direct`: the server does not roll it, or not as this character casts it. */
export type DirectRefusal = CastRefusal | ShapeRefusal;

type Direct = Spell & { readonly effect: SpellEffect };

const economyOf = (castingTime: string): DirectSpell['economy'] =>
  castingTime.startsWith('Reacción')
    ? 'reaction'
    : castingTime.startsWith('Acción adicional')
      ? 'bonus'
      : 'action';

/** The best of those that give it. */
const castingOf = (sources: readonly SheetSpellSource[], spellId: string) =>
  sources
    .filter(({ cantripIds, preparedIds, grantedIds }) =>
      [...cantripIds, ...preparedIds, ...grantedIds].includes(spellId),
    )
    .flatMap(({ id, casting }) => (casting ? [{ ...casting, sourceId: id }] : []))
    .sort((a, b) => b.attackBonus - a.attackBonus)[0];

const boosted = (effect: SpellEffect, { rangeFeet = 0, halfOnMiss }: SpellBoost): SpellEffect => {
  const further = { ...effect, rangeFeet: effect.rangeFeet + rangeFeet };
  return further.kind === 'save' && halfOnMiss ? { ...further, halfOnSuccess: true } : further;
};

const HEALS_MORE = 2;

/** What the features add once it is known what the spell rolls, and with which slot. */
function boostedPower(power: SpellPower, { kind }: SpellEffect, boost: SpellBoost, level: number) {
  const { each = 0, once = 0 } = boost;
  const more = HEALS_MORE + level;
  if (kind === 'heal') {
    const dice = boost.healsWhole ? mostOf(power.dice) : power.dice;
    return {
      ...power,
      dice: boost.healsMore ? plusDamage(dice, more) : dice,
      ...(boost.healsCaster && { healsCaster: more }),
    };
  }
  // A save is for one roll that all take; rays and darts have their own.
  const rolledOnce = kind === 'save';
  return {
    ...power,
    dice: plusDamage(power.dice, each + (rolledOnce ? once : 0)),
    ...(!rolledOnce && once > 0 && { once }),
    ...(kind === 'attack' && boost.halfOnMiss && { halfOnMiss: true }),
    ...(boost.sculpts && { spares: 1 + level }),
  };
}

/** The spells it has ready that the server rolls whole, as this character casts them. */
export function directSpells(character: Character, profile: RuleProfile): Direct[] {
  const { alteredSpellIds, spellBoosts, spellSources } = factsOf(character, profile);
  return readySpells(character, profile).flatMap((spell) => {
    const { id, effect } = spell;
    return effect === undefined ||
      alteredSpellIds.includes(id) ||
      castingOf(spellSources, id) === undefined
      ? []
      : [{ ...spell, effect: boosted(effect, spellBoosts[id] ?? {}) }];
  });
}

export function directSpell(
  character: Character,
  profile: RuleProfile,
  {
    spellId,
    level,
    keptAt,
    metamagic,
  }: {
    readonly spellId: string;
    readonly level?: number | undefined;
    /** The level at which its caster keeps it up now. */
    readonly keptAt?: number | undefined;
    readonly metamagic?: string | undefined;
  },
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
  const { again } = effect;
  const stats = deriveStats(character, profile);
  if (stats.spellcastingBlocked) return refused('armor_blocks');
  const repeats = again !== undefined && keptAt !== undefined;
  const cast =
    spell.level === 0 || repeats ? null : castSpell(character, profile, { spellId, level });
  if (cast?.ok === false) return refused(cast.code);
  const { spellBoosts, spellSources } = factsOf(character, profile);
  const { abilityId, attackBonus, saveDc, sourceId } = castingOf(
    spellSources,
    spellId,
  ) as NonNullable<ReturnType<typeof castingOf>>;
  const slotLevel = (repeats ? keptAt : cast?.line.amount) ?? 0;
  const { modifier } = stats.abilities.find(({ id }) => id === abilityId) as AbilityStats;
  const { dice, ...power } = boostedPower(
    spellPower(spell, effect, { characterLevel: stats.totalLevel, slotLevel }),
    effect,
    spellBoosts[spellId] ?? {},
    slotLevel,
  );
  // Stryker disable next-line ConditionalExpression: equivalent, no other kind has what is read of it
  const ray = effect.kind === 'attack' ? effect : undefined;
  const adds = ray?.addsModifier;
  const plain: DirectSpell = {
    id: spellId,
    name,
    economy: repeats ? again : ray?.hurled ? 'action' : economyOf(castingTime),
    ...(repeats && { repeats, concentrates: { spellId, level: keptAt } }),
    effect,
    ...power,
    dice: adds ? plusDamage(dice, modifier) : dice,
    attackBonus,
    saveDc,
    ...(sourceId === 'class-sorcerer' && { ofSorcerer: true }),
    modifier,
    ...(ray?.explodes && { explodes: modifier }),
    ...(ray?.halfOnMiss && { halfOnMiss: true }),
    ...(ray?.leapFeet && { leaps: slotLevel }),
    ...(cast && { line: cast.line }),
    ...(cast?.slot && { slot: cast.slot }),
    ...(cast?.concentrates && { concentrates: cast.concentrates }),
  };
  return metamagic === undefined
    ? { ok: true, spell: plain }
    : withMetamagic(character, profile, plain, metamagic);
}
