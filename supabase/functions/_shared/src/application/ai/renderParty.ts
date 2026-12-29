// Generated from src/application/ai/renderParty.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { DistanceUnit } from '../../domain/campaign/distanceUnit.ts';
import type { Character } from '../../domain/character/Character.ts';
import type { HealingLeft } from '../../domain/character/ClassFeatures.ts';
import type { DerivedStats } from '../../domain/character/DerivedStats.ts';
import { deriveStats } from '../../domain/character/deriveStats.ts';
import { isThere } from '../../domain/character/Homebrew.ts';
import { slotsOf } from '../../domain/character/spellSlots.ts';
import type { MagicRecovery } from '../../domain/mechanics/SheetLayout.ts';
import type {
  CharacterClass,
  RuleProfile,
  Species,
  Spell,
  SpellEffect,
} from '../../domain/rules/RuleProfile.ts';
import { spellPower } from '../../domain/rules/spellPower.ts';
import { feetToMeters, metersToFeet } from '../../domain/shared/units.ts';
import {
  diceAt,
  diceOf,
  type FreeSpellLeft,
  freeSpellsLeft,
  readySpells,
  rollsOf,
} from '../character/castSpell.ts';
import { directSpells } from '../character/directSpell.ts';
import { type HomebrewCard, homebrewCards } from '../character/sheet/homebrew.ts';
import { recoveriesLeft, sorceryLeft } from '../character/spentMagic.ts';
import { list, quote } from './promptText.ts';

/** `companion`: an AI plays it, so others know whom they may speak for. */
export type PartyMember = {
  character: Character;
  tokenId: string | null;
  companion?: boolean;
  /** 0 to 6. */
  exhaustion?: number;
  concentration?: { spellId: string; level: number } | undefined;
  /** Told with no combat on: in one, its turn lists them. */
  healing?: readonly HealingLeft[] | undefined;
};

const signed = (value: number): string => (value >= 0 ? `+${value}` : `${value}`);

const lengthWords = (metres: number, unit: DistanceUnit): string =>
  unit === 'm' ? `${metres} m` : `${metersToFeet(metres)} ft`;

/** A person wrote it all, so it is quoted. */
function renderHomebrew(card: HomebrewCard): string {
  const { id, name, baseName, casting, equipped, effects, cost, uses } = card;
  const does = effects.length === 0 ? 'nothing special at this table' : quote(effects.join('; '));
  return [
    `- ${quote(name)} (${casting === null ? 'item' : 'spell'} ${id}, made from: ${baseName}${equipped ? ', in use' : ''}): ${does}`,
    ...(cost === '' ? [] : [`in return: ${quote(cost)}`]),
    ...(uses === null ? [] : [uses]),
  ].join('; ');
}

const listOrNone = (label: string, entries: readonly string[]): string =>
  list(label, entries.length === 0 ? ['none'] : entries);

const stackOf = (name: string, quantity: number, note = ''): string =>
  `${name}${quantity > 1 ? ` x${quantity}` : ''}${note}`;

/** Story things were named by a person or a model, so they are quoted. */
function renderBelongings({ equipment, keepsakes = [], coins }: Character): string[] {
  const purse = Object.entries(coins).filter(([, amount]) => amount > 0);
  return [
    listOrNone(
      'Equipment',
      equipment.map((e) => stackOf(e.itemId, e.quantity, e.equipped ? ' (in use)' : '')),
    ),
    listOrNone(
      'Things of the story',
      keepsakes.map((k) => stackOf(quote(k.name), k.quantity)),
    ),
    listOrNone(
      'Coins',
      purse.map(([currencyId, amount]) => `${amount} ${currencyId}`),
    ),
  ];
}

/** A spell with dice and no roll always takes effect. */
function rollText(spell: Spell): string[] {
  const rolls = rollsOf(spell);
  return rolls.length === 0 && diceOf(spell).length > 0
    ? ['no roll to hit: apply its dice, never attack']
    : rolls;
}

const aimText = (effect: SpellEffect, targets: number, unit: DistanceUnit): string => {
  const area = 'area' in effect;
  if (effect.kind === 'smite') return 'right after it lands a melee attack, on whoever took it';
  if (effect.kind === 'snare') return 'right after it hits with a weapon, on whoever took it';
  if (effect.rangeFeet === 0) return 'an area from itself';
  const reach = `within ${lengthWords(feetToMeters(effect.rangeFeet), unit)}`;
  if (effect.kind === 'curse') {
    return `on one creature ${reach}, and from then on the server adds its dice to each hit on it`;
  }
  return area ? `an area ${reach}` : targets > 1 ? `up to ${targets} targets ${reach}` : reach;
};

const AGAIN: Readonly<Record<NonNullable<SpellEffect['again']>, string>> = {
  action: 'then again each turn with an action',
  bonus: 'then again each turn with a bonus action',
};

const MOVED = 'cast again on another creature once that one falls';

/** The name is what players write. Dice go with those the model resolves, as it may remember the ones of another edition. */
const spellText =
  (whole: ReadonlySet<string>, characterLevel: number, unit: DistanceUnit) =>
  (spell: Spell): string => {
    const { effect } = spell;
    const facts = [
      spell.name,
      ...(spell.level > 0 ? [`${spell.level}`] : []),
      ...(effect && whole.has(spell.id)
        ? [
            'whole',
            aimText(
              effect,
              spellPower(spell, effect, { characterLevel, slotLevel: spell.level }).targets,
              unit,
            ),
            ...(spell.castingTime.startsWith('Reacción')
              ? ['a reaction, right after a creature hurts it, in the turn of any']
              : []),
            // Stryker disable next-line ConditionalExpression: equivalent, no other kind has them
            ...(effect.kind === 'attack' && effect.orTypeIds
              ? [`damage to choose: ${[effect.damageTypeId, ...effect.orTypeIds].join(' or ')}`]
              : []),
            ...(effect.later ? ['its damage in later turns too'] : []),
            ...(effect.again ? [effect.kind === 'curse' ? MOVED : AGAIN[effect.again]] : []),
          ]
        : [...rollText(spell), ...diceAt(spell, characterLevel)]),
    ];
    return `${spell.id} (${facts.join(', ')})`;
  };

const RECOVERED: Readonly<Record<MagicRecovery['gives']['kind'], string>> = {
  slots: 'when a short rest is over',
  points: 'when a short rest is over',
  pact: 'with a rite of a minute',
};

const freeText = ({ spellId, uses, left, self }: FreeSpellLeft): string =>
  `${spellId} (${uses === null ? 'any time' : `${left} of ${uses}`}${self ? ', only on itself' : ''})`;

function renderSpells(
  character: Character,
  stats: DerivedStats,
  profile: RuleProfile,
  unit: DistanceUnit,
): string[] {
  const whole = new Set(directSpells(character, profile).map(({ id }) => id));
  const textOf = spellText(whole, stats.totalLevel, unit);
  const ready = readySpells(character, profile);
  const cantrips = ready.filter(({ level }) => level === 0).map(textOf);
  const leveled = ready.filter(({ level }) => level > 0).map(textOf);
  const slots = slotsOf(stats, character.spentSlots);
  const sorcery = sorceryLeft(character, profile);
  const recoveries = recoveriesLeft(character, profile);
  const free = freeSpellsLeft(character, profile).filter(({ left }) => left !== 0);
  return [
    ...stats.spellcasting.map(
      ({ attackBonus, saveDc, abilityId }) =>
        `Spellcasting (${abilityId}): spell attack ${signed(attackBonus)}, save DC ${saveDc}, and ${signed(attackBonus - stats.proficiencyBonus)} to the dice of a spell that heals`,
    ),
    ...(cantrips.length > 0
      ? [list('Cantrips (name, and "whole" and its reach, or attack or save and dice)', cantrips)]
      : []),
    ...(leveled.length > 0
      ? [
          list(
            'Spells ready (name, level, and "whole" and its reach, or attack or save and dice)',
            leveled,
          ),
        ]
      : []),
    ...(free.length > 0 ? [list('Cast without a slot', free.map(freeText))] : []),
    ...(slots.length > 0
      ? [
          list(
            'Spell slots left',
            slots.map(({ level, left, total }) => `level ${level}: ${left} of ${total}`),
          ),
        ]
      : []),
    ...(sorcery === null
      ? []
      : [
          list(
            `Sorcery points left ${sorcery.left} of ${sorcery.points}; metamagic (cost)`,
            sorcery.options.map(({ id, cost }) => `${id} (${cost})`),
          ),
        ]),
    ...(recoveries.length > 0
      ? [
          list(
            'Can recover magic',
            recoveries.map(({ gives }) => RECOVERED[gives.kind]),
          ),
        ]
      : []),
  ];
}

const renderHealing = (healing: readonly HealingLeft[]): string[] =>
  healing.length === 0
    ? []
    : [
        list(
          'Heals with no spell, with heal_with_feature and never with heal or set_condition (left until a rest)',
          healing.map(
            ({ id, left, max, cost }) =>
              `${id} (${left} of ${max}${cost > 1 ? `, ${cost} each time` : ''})`,
          ),
        ),
      ];

/** Rules in full: what it does turn after turn is nowhere else in the context. */
function renderConcentration(
  { spellId, level }: { spellId: string; level: number },
  { spells }: RuleProfile,
): string {
  const spell = spells.find(({ id }) => id === spellId);
  const rules =
    spell === undefined
      ? ''
      : ` (${spell.duration}): ${JSON.stringify([spell.description, spell.higherLevel ?? ''].join(' ').trim())}`;
  return `Concentrating on ${spellId}, ${level === 0 ? 'a cantrip' : `cast at level ${level}`}${rules}. Whoever plays it may cast another spell of concentration over it, which ends this one, with nothing to ask. It is still in force: when its rules say that it hurts or hinders somebody again, as a turn begins or ends or as they enter it, write that down with lasting_effect and the server plays it; what it does to somebody who enters it in the middle of a turn is yours to play, with force_save or apply_damage`;
}

const renderTraits = ({ speciesChoices }: Character, { traits, choices }: Species): string => {
  const lineages = choices.flatMap((choice) =>
    choice.kind === 'lineage'
      ? choice.options.filter(({ id }) => id === speciesChoices[choice.id])
      : [],
  );
  return list(
    'Species traits (what the server rolls already counts their resistances, their advantage on saving throws and their luck; the rest is yours)',
    [...traits, ...lineages].map(({ name }) => name),
  );
};

/** Name and personality are quoted as data. */
export function renderSheet(
  { character, tokenId, companion, exhaustion = 0, concentration, healing = [] }: PartyMember,
  profile: RuleProfile,
  unit: DistanceUnit,
): string {
  // deriveStats has refused any species or class the profile does not know.
  const stats = deriveStats(character, profile);
  const species = profile.species.find((s) => s.id === character.speciesId) as Species;
  const classes = character.classes
    .map((c) => {
      const found = profile.classes.find((k) => k.id === c.classId) as CharacterClass;
      return `${found.name[character.grammaticalGender]} ${c.level}`;
    })
    .join(', ');
  const temporary =
    character.hitPoints.temporary > 0 ? ` (+${character.hitPoints.temporary} temporary)` : '';
  const lines = [
    `## ${JSON.stringify(character.name)} (id ${character.id}${tokenId === null ? '' : `, token ${tokenId}`}${companion === true ? ', AI companion' : ''}): ${species.name}, ${classes}`,
    `HP ${character.hitPoints.current}/${stats.maxHitPoints}${temporary}, AC ${stats.armorClass.value}, speed ${lengthWords(stats.speed, unit)}, initiative ${signed(stats.initiative)}, proficiency ${signed(stats.proficiencyBonus)}, passive Perception ${stats.passivePerception}${exhaustion > 0 ? `, exhaustion ${exhaustion}` : ''}`,
    list(
      'Abilities',
      stats.abilities.map((a) => `${a.id} ${a.score} (${signed(a.modifier)})`),
    ),
    list(
      'Saving throws',
      stats.savingThrows.map((s) => `${s.abilityId} ${signed(s.bonus)}${s.proficient ? '*' : ''}`),
    ),
    list(
      'Skills',
      stats.skills
        .filter((s) => s.proficiency !== 'none')
        .map((s) => `${s.skillId} ${signed(s.bonus)}`),
    ),
  ];
  lines.push(renderTraits(character, species));
  lines.push(...renderSpells(character, stats, profile, unit));
  lines.push(...renderHealing(healing));
  if (concentration) lines.push(renderConcentration(concentration, profile));
  lines.push(...renderBelongings(character));
  const homebrew = homebrewCards({ homebrew: (character.homebrew ?? []).filter(isThere) }, profile);
  if (homebrew.length > 0) {
    lines.push('Homebrew items:', ...homebrew.map(renderHomebrew));
  }
  if (character.personality !== null) {
    lines.push(`Personality: ${JSON.stringify(character.personality.traits)}`);
  }
  return lines.join('\n');
}

export const renderParty = (
  party: readonly PartyMember[],
  profile: RuleProfile,
  unit: DistanceUnit,
): string => ['# Party', ...party.map((member) => renderSheet(member, profile, unit))].join('\n');
