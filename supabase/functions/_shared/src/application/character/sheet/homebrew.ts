// Generated from src/application/character/sheet/homebrew.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Character } from '../../../domain/character/Character.ts';
import {
  baseSpellOf,
  type HomebrewEffect,
  type HomebrewFoe,
  type HomebrewItem,
  type HomebrewRoll,
  type HomebrewSpent,
  hasPower,
  isThere,
} from '../../../domain/character/Homebrew.ts';
import type { HomebrewStanding } from '../../../domain/mechanics/homebrewAtTable.ts';
import { heals } from '../../../domain/mechanics/homebrewHealing.ts';
import type { RuleProfile, Spell } from '../../../domain/rules/RuleProfile.ts';
import { formatSigned, nameOf, spellSubtitle } from '../../compendium/format.ts';
import { catalogueOf } from '../wizard/catalogue.ts';

export interface HomebrewCard {
  readonly id: string;
  readonly name: string;
  readonly baseItemId: string;
  readonly baseName: string;
  /** How the spell it is made from is cast; null for an item. */
  readonly casting: string | null;
  /** The file of its own picture; undefined for one that has none. */
  readonly imageAssetId: string | undefined;
  readonly offRules: boolean;
  /** What it is worth at the table where it is seen, when it does not simply count; null when it does. */
  readonly standing: string | null;
  readonly equipped: boolean;
  /** Whether wearing or wielding it means something, which it does not once it has vanished. */
  readonly wearable: boolean;
  readonly effects: readonly string[];
  readonly cost: string;
  /** What is left of its uses; null when it has no end. */
  readonly uses: string | null;
  readonly canSpend: boolean;
  /** Whether spending a use gives hit points back here and now. */
  readonly canHeal: boolean;
  readonly canRecover: boolean;
  readonly story: readonly { readonly label: string; readonly text: string }[];
}

const DATE = new Intl.DateTimeFormat('es', { dateStyle: 'long', timeZone: 'UTC' });

const foeText = (foe: HomebrewFoe, profile: RuleProfile): string =>
  foe.kind === 'type'
    ? `criaturas de tipo ${nameOf(profile.creatureTypes, foe.creatureTypeId).toLowerCase()}`
    : foe.text;

const damageName = (id: string, profile: RuleProfile): string =>
  nameOf(profile.damageTypes, id).toLowerCase();

function rollText(roll: HomebrewRoll, profile: RuleProfile): string {
  switch (roll.kind) {
    case 'ability':
      return `las pruebas de ${nameOf(profile.abilities, roll.abilityId)}`;
    case 'skill':
      return `las pruebas de ${nameOf(profile.skills, roll.skillId)}`;
    case 'save':
      return `las salvaciones de ${nameOf(profile.abilities, roll.abilityId)}`;
  }
}

/** What an effect does, as a person reads it. */
export function effectText(effect: HomebrewEffect, profile: RuleProfile): string {
  switch (effect.kind) {
    case 'attack':
      return `${formatSigned(effect.bonus)} al ataque y al daño`;
    case 'armor-class':
      return `${formatSigned(effect.bonus)} a la clase de armadura`;
    case 'damage': {
      const type =
        effect.damageTypeId === null ? '' : ` de tipo ${damageName(effect.damageTypeId, profile)}`;
      const against = effect.against === null ? '' : ` contra ${foeText(effect.against, profile)}`;
      return `+${effect.dice} de daño${type}${against}`;
    }
    case 'healing':
      return `Cura ${effect.dice} puntos de golpe`;
    case 'resistance':
      return `Resistencia al daño de tipo ${damageName(effect.damageTypeId, profile)}`;
    case 'advantage':
      return `Ventaja en ${rollText(effect.on, profile)}`;
    case 'words':
      return effect.text;
  }
}

const WHEN_SPENT: Readonly<Record<HomebrewSpent, string>> = {
  plain: 'Al gastarse, vuelve a ser un objeto normal.',
  gone: 'Al gastarse, desaparece.',
  recharge: 'Se puede recargar.',
};

const NOW_SPENT: Readonly<Record<HomebrewSpent, string>> = {
  plain: 'Gastado: ahora es un objeto normal.',
  gone: 'Gastado: ya no existe, pero queda su historia.',
  recharge: 'Gastado hasta que se recargue.',
};

function usesText({ uses }: HomebrewItem): string | null {
  if (uses.kind === 'always') return null;
  if (uses.kind === 'daily') {
    return uses.spent ? 'Una vez al día: ya se ha usado hoy.' : 'Una vez al día.';
  }
  if (uses.left <= 0) return NOW_SPENT[uses.whenSpent];
  const left = uses.maximum === 1 ? 'Un solo uso.' : `Cargas: ${uses.left} de ${uses.maximum}.`;
  return `${left} ${WHEN_SPENT[uses.whenSpent]}`;
}

/** Whether a use can come back: the one of the day, or the charges of what recharges. */
const canRecover = ({ uses }: HomebrewItem): boolean =>
  uses.kind === 'charges'
    ? uses.whenSpent === 'recharge' && uses.left < uses.maximum
    : !hasPower({ uses });

const originText = ({ origin, madeOn }: HomebrewItem): string =>
  origin.kind === 'earlier'
    ? 'Viene de partidas anteriores a Bedian.'
    : `En «${origin.campaignName}», el ${DATE.format(new Date(madeOn))}.`;

const WORN_EFFECTS: readonly HomebrewEffect['kind'][] = ['armor-class', 'resistance', 'advantage'];

/** What it is where it does nothing special. */
export const plainOf = ({ casting }: Pick<HomebrewCard, 'casting'>): string =>
  casting === null ? 'un objeto normal' : 'un conjuro normal';

function standingText(standing: HomebrewStanding, plain: string): string | null {
  switch (standing) {
    case 'counts':
      return null;
    case 'plain':
      return `En esta mesa cuenta como ${plain}.`;
    case 'waiting':
      return `Falta el visto bueno del máster: por ahora, en esta mesa cuenta como ${plain}.`;
  }
}

function castingText(spell: Spell, profile: RuleProfile): string {
  const school = nameOf(profile.spellSchools, spell.school);
  return `${spellSubtitle(spell, school)}. Se lanza como ${spell.name}: ${spell.castingTime.toLowerCase()}, alcance ${spell.range.toLowerCase()}.`;
}

function cardOf(
  item: HomebrewItem,
  profile: RuleProfile,
  standing: HomebrewStanding,
): HomebrewCard {
  const { baseItemId, effects } = item;
  const spell = baseSpellOf(item, profile);
  const gear =
    spell === undefined &&
    [...profile.armors, ...profile.weapons].some(({ id }) => id === baseItemId);
  const casting = spell === undefined ? null : castingText(spell, profile);
  const canSpend = item.uses.kind !== 'always' && hasPower(item);
  return {
    id: item.id,
    name: item.name,
    baseItemId,
    imageAssetId: item.imageAssetId,
    baseName: spell === undefined ? nameOf(catalogueOf(profile), baseItemId) : spell.name,
    casting,
    offRules: item.offRules,
    standing: standingText(standing, plainOf({ casting })),
    equipped: item.equipped,
    wearable: isThere(item) && (gear || effects.some(({ kind }) => WORN_EFFECTS.includes(kind))),
    effects: effects.map((effect) => effectText(effect, profile)),
    cost: item.cost,
    uses: usesText(item),
    canSpend,
    canHeal: canSpend && standing === 'counts' && heals(item),
    canRecover: canRecover(item),
    story: [
      { label: `Lo creó ${item.madeBy}`, text: originText(item) },
      { label: 'Para qué', text: item.purpose === '' ? 'Sin apuntar.' : item.purpose },
    ],
  };
}

/** The homebrew items of a character as its sheet shows them; `standingOf` says how each stands at the table where it is open. */
export const homebrewCards = (
  { homebrew = [] }: Pick<Character, 'homebrew'>,
  profile: RuleProfile,
  standingOf: (item: HomebrewItem) => HomebrewStanding = () => 'counts',
): readonly HomebrewCard[] => homebrew.map((item) => cardOf(item, profile, standingOf(item)));
