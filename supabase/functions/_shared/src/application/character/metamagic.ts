// Generated from src/application/character/metamagic.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Character } from '../../domain/character/Character.ts';
import type { DirectSpell } from '../../domain/character/DirectSpell.ts';
import type { RuleProfile } from '../../domain/rules/RuleProfile.ts';
import { sorceryLeft } from './spentMagic.ts';

const TOUCH_FEET = 5;
const FAR_TOUCH_FEET = 30;

/** Null when it changes nothing of that spell. */
type Shape = (spell: DirectSpell) => DirectSpell | null;

const distant: Shape = (spell) => {
  const { effect } = spell;
  if (effect.rangeFeet < TOUCH_FEET) return null;
  const rangeFeet = effect.rangeFeet === TOUCH_FEET ? FAR_TOUCH_FEET : effect.rangeFeet * 2;
  return { ...spell, effect: { ...effect, rangeFeet } };
};

/** Those the server applies by itself. */
const SHAPES: Readonly<Record<string, Shape>> = {
  'careful-spell': (spell) =>
    'area' in spell.effect
      ? { ...spell, spares: (spell.spares ?? 0) + Math.max(1, spell.modifier) }
      : null,
  'distant-spell': distant,
  'heightened-spell': (spell) =>
    spell.effect.kind === 'save' ? { ...spell, heightened: true } : null,
  'quickened-spell': (spell) =>
    spell.economy === 'action' ? { ...spell, economy: 'bonus' } : null,
  'subtle-spell': (spell) => spell,
};

export type ShapeRefusal = 'not_direct' | 'no_metamagic';

/** `not_direct` for a metamagic that is left to the game master. */
export function withMetamagic(
  character: Character,
  profile: RuleProfile,
  spell: DirectSpell,
  metamagic: string,
):
  | { readonly ok: true; readonly spell: DirectSpell }
  | { readonly ok: false; readonly code: ShapeRefusal } {
  const sorcery = sorceryLeft(character, profile);
  const option = sorcery?.options.find(({ id }) => id === metamagic);
  if (!sorcery || !option || option.cost > sorcery.left || !spell.ofSorcerer) {
    return { ok: false, code: 'no_metamagic' };
  }
  const shape = SHAPES[metamagic];
  if (shape === undefined) return { ok: false, code: 'not_direct' };
  const shaped = shape(spell);
  if (shaped === null) return { ok: false, code: 'no_metamagic' };
  const { name, cost } = option;
  const sorceryPoints = { name, cost, was: sorcery.points - sorcery.left };
  return { ok: true, spell: { ...shaped, sorceryPoints } };
}
