// Generated from src/application/compendium/format.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type {
  AbilityId,
  ArmorCategory,
  Attunement,
  CharacterClass,
  FeatCategory,
  FeatPrerequisite,
  Money,
  Monster,
  MonsterDamageModifier,
  Spell,
  SpellComponents,
} from '../../domain/rules/RuleProfile.ts';
import type { Lookups } from './CompendiumRepository.ts';

const FRACTIONS: Readonly<Record<number, string>> = { 0.125: '1/8', 0.25: '1/4', 0.5: '1/2' };

export function formatChallengeRating(rating: number): string {
  return FRACTIONS[rating] ?? String(rating);
}

export function formatSigned(value: number): string {
  return value < 0 ? `−${-value}` : `+${value}`;
}

export function formatNumber(value: number): string {
  return value.toLocaleString('es', { maximumFractionDigits: 2 });
}

export function formatMetres(metres: number): string {
  return `${formatNumber(metres)} m`;
}

export function formatKilograms(kilograms: number): string {
  return `${formatNumber(kilograms)} kg`;
}

export function formatMoney(
  money: Money,
  currencies: readonly { id: string; abbreviation: string }[],
): string {
  const currency = currencies.find((candidate) => candidate.id === money.currencyId);
  return `${formatNumber(money.amount)} ${currency?.abbreviation ?? money.currencyId}`;
}

export function nameOf(table: readonly { id: string; name: string }[], id: string): string {
  return table.find((entry) => entry.id === id)?.name ?? id;
}

export function abilityAbbreviation(
  abilities: readonly { id: string; abbreviation: string }[],
  id: string,
): string {
  return abilities.find((ability) => ability.id === id)?.abbreviation ?? id;
}

const ALTERNATIVES = new Intl.ListFormat('es', { type: 'disjunction' });

/** Spanish alternatives: "A o B", "A, B o C". */
export function orList(items: readonly string[]): string {
  return ALTERNATIVES.format(items);
}

const CONJUNCTION = new Intl.ListFormat('es', { type: 'conjunction' });

/** Spanish enumeration: "A y B", "A, B y C". */
export function andList(items: readonly string[]): string {
  return CONJUNCTION.format(items);
}

export function joinNames(
  table: readonly { id: string; name: string }[],
  ids: readonly string[],
  separator = ', ',
): string {
  return ids.map((id) => nameOf(table, id)).join(separator);
}

export function spellSubtitle(spell: Spell, schoolName: string): string {
  const school = schoolName.toLowerCase();
  return spell.level === 0 ? `Truco de ${school}` : `${schoolName} de nivel ${spell.level}`;
}

export function spellCastingTime(spell: Spell): string {
  return spell.ritual ? `${spell.castingTime} o ritual` : spell.castingTime;
}

export function spellComponents(components: SpellComponents): string {
  const letters = [
    components.verbal ? 'V' : '',
    components.somatic ? 'S' : '',
    components.material === null ? '' : `M (${components.material})`,
  ].filter((part) => part !== '');
  return letters.join(', ');
}

export function spellHigherLevelLabel(spell: Spell): string {
  return spell.level === 0 ? 'Mejora de truco' : 'Con un espacio de nivel superior';
}

export const FEAT_CATEGORY_NAMES: Readonly<Record<FeatCategory, string>> = {
  origin: 'De origen',
  general: 'General',
  'fighting-style': 'Estilo de combate',
  'epic-boon': 'Don épico',
};

const PREREQUISITE_FEATURES: Readonly<Record<string, string>> = {
  'fighting-style': 'Estilo de combate',
  spellcasting: 'Lanzamiento de conjuros',
};

export function prerequisiteText(
  prerequisite: FeatPrerequisite | null,
  abilities: readonly { id: AbilityId; name: string }[],
): string | null {
  if (prerequisite === null) return null;
  const parts: string[] = [];
  if (prerequisite.minLevel !== null) parts.push(`Nivel ${prerequisite.minLevel}`);
  if (prerequisite.abilityScore !== null) {
    const names = orList(prerequisite.abilityScore.abilities.map((id) => nameOf(abilities, id)));
    parts.push(`${names} ${prerequisite.abilityScore.minimum} o más`);
  }
  if (prerequisite.featureId !== null)
    parts.push(PREREQUISITE_FEATURES[prerequisite.featureId] ?? 'Un rasgo de clase');
  return parts.join('; ');
}

export const FEAT_SUBTITLES: Readonly<Record<FeatCategory, string>> = {
  origin: 'Dote de origen',
  general: 'Dote general',
  'fighting-style': 'Dote de estilo de combate',
  'epic-boon': 'Dote de don épico',
};

export function attunementText(attunement: Attunement | null): string {
  if (attunement === null) return 'No la requiere';
  return attunement.restriction === null ? 'Sí' : `Sí, por ${attunement.restriction}`;
}

export function primaryAbilitiesText(
  characterClass: Pick<CharacterClass, 'primaryAbilities' | 'primaryAbilityMode'>,
  abilities: readonly { id: string; name: string }[],
): string {
  const separator = characterClass.primaryAbilityMode === 'any' ? ' o ' : ' y ';
  return joinNames(abilities, characterClass.primaryAbilities, separator);
}

export const ARMOR_CATEGORY_NAMES: Readonly<Record<ArmorCategory, string>> = {
  light: 'Ligera',
  medium: 'Media',
  heavy: 'Pesada',
  shield: 'Escudo',
};

export function monsterTypeLine(monster: Monster, lookups: Lookups): string {
  const sizes = joinNames(lookups.creatureSizes, monster.sizes, ' o ');
  const tags = monster.tags.length > 0 ? ` (${monster.tags.join(', ')})` : '';
  const swarm =
    monster.swarmSize === null
      ? ''
      : ` (enjambre de criaturas de tamaño ${nameOf(lookups.creatureSizes, monster.swarmSize)})`;
  const type = nameOf(lookups.creatureTypes, monster.type);
  return `${type} ${sizes}${swarm}${tags}, ${monster.alignment}`;
}

export function damageModifiersText(
  modifiers: readonly MonsterDamageModifier[],
  lookups: Lookups,
): string {
  return modifiers
    .map((modifier) =>
      'note' in modifier ? modifier.note : nameOf(lookups.damageTypes, modifier.damageTypeId),
    )
    .join(', ');
}

export function monsterSpeedsText(monster: Monster, lookups: Lookups): string {
  return monster.speeds
    .map((speed) => {
      const name = speed.modeId === 'walk' ? '' : `${nameOf(lookups.speedModes, speed.modeId)} `;
      const hover = speed.hover ? ' (levitar)' : '';
      const note = speed.note === null ? '' : ` (${speed.note})`;
      return `${name}${formatMetres(speed.metres)}${hover}${note}`;
    })
    .join(', ');
}

export function monsterSensesText(monster: Monster, lookups: Lookups): string {
  const senses = monster.senses.map(
    (sense) => `${nameOf(lookups.senses, sense.senseId)} ${formatMetres(sense.metres)}`,
  );
  const note = monster.sensesNote === null ? [] : [monster.sensesNote];
  return [...senses, ...note, `Percepción pasiva ${monster.passivePerception}`].join(', ');
}

export function monsterChallengeText(monster: Monster): string {
  const { rating, xp, xpInLair } = monster.challenge;
  const lair = xpInLair === null ? '' : `, o ${formatNumber(xpInLair)} en guarida`;
  return `${formatChallengeRating(rating)} (PX ${formatNumber(xp)}${lair})`;
}
