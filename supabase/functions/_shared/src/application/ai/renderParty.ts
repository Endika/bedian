// Generated from src/application/ai/renderParty.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { DistanceUnit } from '../../domain/campaign/distanceUnit.ts';
import type { Character } from '../../domain/character/Character.ts';
import type { DerivedStats } from '../../domain/character/DerivedStats.ts';
import { deriveStats } from '../../domain/character/deriveStats.ts';
import { isThere } from '../../domain/character/Homebrew.ts';
import { slotsOf } from '../../domain/character/spellSlots.ts';
import type { MagicRecovery } from '../../domain/mechanics/SheetLayout.ts';
import type { CharacterClass, RuleProfile, Species, Spell } from '../../domain/rules/RuleProfile.ts';
import { metersToFeet } from '../../domain/shared/units.ts';
import {
  diceOf,
  type FreeSpellLeft,
  freeSpellsLeft,
  readySpells,
  rollsOf,
} from '../character/castSpell.ts';
import { type HomebrewCard, homebrewCards } from '../character/sheet/homebrew.ts';
import { recoveriesLeft, sorceryLeft } from '../character/spentMagic.ts';
import { list, quote } from './promptText.ts';

/** `companion` marks a character that an AI plays, so the game master and the other companions know whom they may speak for. */
export type PartyMember = {
  character: Character;
  tokenId: string | null;
  companion?: boolean;
  /** Its levels of exhaustion, 0 to 6; none when they are not read. */
  exhaustion?: number;
  /** The spell it keeps up with its concentration, and the level it was cast at. */
  concentration?: { spellId: string; level: number } | undefined;
};

const signed = (value: number): string => (value >= 0 ? `+${value}` : `${value}`);

const speedWords = (metres: number, unit: DistanceUnit): string =>
  unit === 'm' ? `${metres} m` : `${metersToFeet(metres)} ft`;

/** A homebrew item as the game master reads it. Everything in it was written by a person, so it goes quoted. */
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

/** What a character carries. The things of the story were named by a person or a model: they go quoted. */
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

/** What the model reads of the rolls of a spell; one with dice and no roll always takes effect. */
function rollText(spell: Spell): string[] {
  const rolls = rollsOf(spell);
  return rolls.length === 0 && diceOf(spell).length > 0
    ? ['no roll to hit: apply its dice, never attack']
    : rolls;
}

/** The dice go with it for a model that remembers those of another edition. */
const spellText = (spell: Spell): string => {
  const facts = [
    ...(spell.level > 0 ? [`${spell.level}`] : []),
    ...rollText(spell),
    ...diceOf(spell),
  ];
  return facts.length > 0 ? `${spell.id} (${facts.join(', ')})` : spell.id;
};

const RECOVERED: Readonly<Record<MagicRecovery['gives']['kind'], string>> = {
  slots: 'when a short rest is over',
  points: 'when a short rest is over',
  pact: 'with a rite of a minute',
};

const freeText = ({ spellId, uses, left, self }: FreeSpellLeft): string =>
  `${spellId} (${uses === null ? 'any time' : `${left} of ${uses}`}${self ? ', only on itself' : ''})`;

/** The spells a character can cast now, by id with their level and their dice, and the slots it has left for them. */
function renderSpells(character: Character, stats: DerivedStats, profile: RuleProfile): string[] {
  const ready = readySpells(character, profile);
  const cantrips = ready.filter(({ level }) => level === 0).map(spellText);
  const leveled = ready.filter(({ level }) => level > 0).map(spellText);
  const slots = slotsOf(stats, character.spentSlots);
  const sorcery = sorceryLeft(character, profile);
  const recoveries = recoveriesLeft(character, profile);
  const free = freeSpellsLeft(character, profile).filter(({ left }) => left !== 0);
  return [
    ...stats.spellcasting.map(
      ({ attackBonus, saveDc, abilityId }) =>
        `Spellcasting (${abilityId}): spell attack ${signed(attackBonus)}, save DC ${saveDc}, and ${signed(attackBonus - stats.proficiencyBonus)} to the dice of a spell that heals`,
    ),
    ...(cantrips.length > 0 ? [list('Cantrips (attack or save, dice)', cantrips)] : []),
    ...(leveled.length > 0 ? [list('Spells ready (level, attack or save, dice)', leveled)] : []),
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

/** A spell that is kept up, with its rules whole: what it goes on doing turn after turn is in no other place of the context. */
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

/** What its species gives it, by name, with the lineage it chose. */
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

/** The name and the personality are text a model or a person wrote: they go quoted, as data. */
export function renderSheet(
  { character, tokenId, companion, exhaustion = 0, concentration }: PartyMember,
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
    `HP ${character.hitPoints.current}/${stats.maxHitPoints}${temporary}, AC ${stats.armorClass.value}, speed ${speedWords(stats.speed, unit)}, initiative ${signed(stats.initiative)}, proficiency ${signed(stats.proficiencyBonus)}, passive Perception ${stats.passivePerception}${exhaustion > 0 ? `, exhaustion ${exhaustion}` : ''}`,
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
  lines.push(...renderSpells(character, stats, profile));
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
