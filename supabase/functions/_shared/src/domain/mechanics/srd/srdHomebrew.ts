// Generated from src/domain/mechanics/srd/srdHomebrew.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { baseSpellOf, type HomebrewEffect, type HomebrewUses } from '../../character/Homebrew.ts';
import { parseDiceSpec } from '../../dice/parseDiceSpec.ts';
import { isFixedDamage, isPlainDamage } from '../../dice/plainDamage.ts';
import type { HomebrewMeasure, HomebrewPolicy, HomebrewWeight } from '../HomebrewPolicy.ts';

/** More than any level allows. */
const BEYOND = 100;

/** What an item of each rarity is worth. */
const UNCOMMON = 1;
const RARE = 3;
const VERY_RARE = 5;
const LEGENDARY = 8;

/** The most an item is worth by the level of its character, which grows with the rarities it finds: room for two small effects at first. */
function allowanceAt(level: number): number {
  if (level >= 17) return 10;
  if (level >= 11) return 6;
  return level >= 5 ? 4 : 2;
}

/** The average of plain dice, or null for a text that is none. */
function averageOf(dice: string): number | null {
  if (!isPlainDamage(dice)) return null;
  if (isFixedDamage(dice)) return Number(dice);
  return parseDiceSpec(dice).terms.reduce(
    (sum, term) =>
      sum +
      (term.kind === 'constant' ? term.value : (term.sign * term.count * (term.sides + 1)) / 2),
    0,
  );
}

/** What a bonus is worth by its size, from 1; one the rules never give is beyond them. */
const byBonus = (bonus: number, worth: readonly number[]): number =>
  bonus <= 0 ? 0 : (worth[bonus - 1] ?? BEYOND);

/** A share of `full`, which is what an average of `reference` is worth. */
const byAverage = (dice: string, reference: number, full: number): number => {
  const average = averageOf(dice);
  return average === null ? BEYOND : Math.max(0, Math.ceil((average / reference) * full));
};

const FLAME_TONGUE = 7;
const DRAGON_SLAYER = 10.5;
const GREATER_HEALING = 14;

const ADVANTAGE = { skill: UNCOMMON, ability: UNCOMMON + 1, save: RARE } as const;

function weigh(effect: HomebrewEffect): HomebrewWeight | null {
  switch (effect.kind) {
    case 'attack':
      return {
        points: byBonus(effect.bonus, [UNCOMMON, RARE, VERY_RARE]),
        likeId: 'weapon',
      };
    case 'armor-class':
      return {
        points: byBonus(effect.bonus, [UNCOMMON + 1, VERY_RARE, LEGENDARY]),
        likeId: 'armor',
      };
    case 'damage':
      // Dragon Slayer is rare for +1 and 3d6 to one type; Flame Tongue, for 2d6 to anyone.
      return effect.against === null
        ? { points: byAverage(effect.dice, FLAME_TONGUE, RARE), likeId: 'flame-tongue' }
        : {
            points: byAverage(effect.dice, DRAGON_SLAYER, RARE - UNCOMMON),
            likeId: 'dragon-slayer',
          };
    case 'healing':
      return {
        points: byAverage(effect.dice, GREATER_HEALING, UNCOMMON),
        likeId: 'potions-of-healing',
      };
    case 'resistance':
      return { points: RARE, likeId: 'ring-of-resistance' };
    case 'advantage':
      return {
        points: ADVANTAGE[effect.on.kind],
        likeId: effect.on.kind === 'skill' ? 'cloak-of-elvenkind' : null,
      };
    case 'words':
      return null;
  }
}

/** Whether it can be used more than once; what cannot, the SRD counts as half. */
const lasts = (uses: HomebrewUses): boolean =>
  uses.kind !== 'charges' || uses.maximum > 1 || uses.whenSpent === 'recharge';

/** A potion heals once, so healing is worth its weight for each time it is there, and has no end when it is there always. */
function healingTimes(uses: HomebrewUses): number {
  if (uses.kind === 'always') return BEYOND;
  if (uses.kind === 'daily') return 2;
  return uses.whenSpent === 'recharge' ? 2 * uses.maximum : uses.maximum;
}

/** What one more level of a spell slot adds: 1d6 of damage to a Fireball, 2d4 to a Healing Word. */
const DAMAGE_PER_SLOT = 3.5;
const HEALING_PER_SLOT = 5;

/** What a cantrip that does more is worth to begin with, as it is cast without a slot. */
const AT_WILL = 2;

const MAX_SPELL_LEVEL = 9;

/** How many levels higher a spell is for what it does besides the one it is made from. */
function weighOnSpell(effect: HomebrewEffect): HomebrewWeight | null {
  switch (effect.kind) {
    case 'damage':
      return { points: byAverage(effect.dice, DAMAGE_PER_SLOT, 1), likeId: null };
    case 'healing':
      return { points: byAverage(effect.dice, HEALING_PER_SLOT, 1), likeId: null };
    case 'words':
      return null;
    default:
      return { points: BEYOND, likeId: null };
  }
}

/** A spell weighed as the level it would have, against the highest one a full caster of the level casts. */
function measureSpell(
  spellLevel: number,
  effects: readonly HomebrewEffect[],
  level: number,
): HomebrewMeasure {
  const weights = effects.map(weighOnSpell);
  const more = weights.reduce((sum, weight) => sum + (weight?.points ?? 0), 0);
  return {
    weights,
    total: more + (spellLevel === 0 && more > 0 ? AT_WILL : spellLevel),
    allowance: Math.min(MAX_SPELL_LEVEL, Math.ceil(level / 2)),
  };
}

/** The SRD weighed by the rarity of its own magic items: what a character of the level may find. */
export const srdHomebrew: HomebrewPolicy = {
  measure(item, level, profile) {
    const { effects, uses } = item;
    const spell = baseSpellOf(item, profile);
    if (spell !== undefined) return measureSpell(spell.level, effects, level);
    const weights = effects.map(weigh);
    const total = effects.reduce((sum, { kind }, index) => {
      const points = weights[index]?.points ?? 0;
      if (kind === 'healing') return sum + points * healingTimes(uses);
      return sum + (lasts(uses) ? points : points / 2);
    }, 0);
    return { weights, total, allowance: allowanceAt(level) };
  },
};
