import { abilityModifier } from '../../../domain/rules/abilityModifier.ts';
import type {
  AbilityId,
  Monster,
  MonsterAbility,
  MonsterConditionImmunity,
  MonsterDamageModifier,
  MonsterEntry,
  MonsterIndexEntry,
  MonsterLegendaryActions,
  MonsterSense,
  MonsterSkill,
  MonsterSpeed,
} from '../../../domain/rules/RuleProfile.ts';
import { feetToMeters } from '../../../domain/shared/units.ts';
import {
  CONDITION_IDS,
  CREATURE_SIZE_IDS,
  CREATURE_TYPE_IDS,
  DAMAGE_TYPE_IDS,
  SENSE_IDS,
  SPEED_MODE_IDS,
} from './creatures.ts';
import type { ClassFixes, MonsterSpeedFix } from './fixes.ts';
import { type Glossary, type MonsterEntryText, type MonsterText, translate } from './glossary.ts';
import { attackFrom, attacksPerActionFrom, saveFrom } from './monsterAttacks.ts';
import type { RawMonster } from './raw.ts';

export class MonsterDataError extends Error {
  constructor(monsterId: string, problem: string) {
    super(`Monster "${monsterId}" ${problem}`);
    this.name = 'MonsterDataError';
  }
}

const ABILITIES: readonly [keyof RawMonster, AbilityId][] = [
  ['strength', 'str'],
  ['dexterity', 'dex'],
  ['constitution', 'con'],
  ['intelligence', 'int'],
  ['wisdom', 'wis'],
  ['charisma', 'cha'],
];

const SAVING_THROW_PREFIX = 'saving-throw-';
const SKILL_PREFIX = 'skill-';

/** A swarm is a creature type of its own in the data: the type and the size of its members. */
const SWARMS: ReadonlyMap<string, { readonly type: string; readonly size: string }> = new Map([
  ['swarm of tiny beasts', { type: 'beast', size: 'tiny' }],
  ['swarm of tiny undead', { type: 'undead', size: 'tiny' }],
]);

const isSize = (value: string): boolean => (CREATURE_SIZE_IDS as readonly string[]).includes(value);

const isCreatureType = (value: string): boolean =>
  (CREATURE_TYPE_IDS as readonly string[]).includes(value);

const isDamageType = (value: string): boolean =>
  (DAMAGE_TYPE_IDS as readonly string[]).includes(value);

/** "30 ft." is 9 metres. */
function metresOf(monsterId: string, distance: string): number {
  const [amount, unit, ...rest] = distance.split(' ');
  if (unit !== 'ft.' || rest.length > 0 || !Number.isInteger(Number(amount))) {
    throw new MonsterDataError(monsterId, `has the unreadable distance "${distance}"`);
  }
  return feetToMeters(Number(amount));
}

function sizesOf(raw: RawMonster): string[] {
  const sizes = raw.size.split(' or ').map((size) => size.toLowerCase());
  for (const size of sizes) {
    if (!isSize(size)) {
      throw new MonsterDataError(raw.index, `has an unsupported size "${raw.size}"`);
    }
  }
  return sizes;
}

function typeOf(raw: RawMonster): { type: string; swarmSize: string | null } {
  const swarm = SWARMS.get(raw.type);
  if (swarm !== undefined) {
    return { type: swarm.type, swarmSize: swarm.size };
  }
  if (!isCreatureType(raw.type)) {
    throw new MonsterDataError(raw.index, `has an unsupported type "${raw.type}"`);
  }
  return { type: raw.type, swarmSize: null };
}

function speedsOf(raw: RawMonster, fixes: ClassFixes): MonsterSpeed[] {
  if (Object.hasOwn(fixes.monsterSpeeds, raw.index)) {
    return (fixes.monsterSpeeds[raw.index] as readonly MonsterSpeedFix[]).map(
      ({ mode, metres, note }) => ({ modeId: mode, metres, hover: false, note }),
    );
  }
  for (const key of Object.keys(raw.speed)) {
    if (key !== 'hover' && !(SPEED_MODE_IDS as readonly string[]).includes(key)) {
      throw new MonsterDataError(raw.index, `has the unsupported speed "${key}"`);
    }
  }
  return SPEED_MODE_IDS.filter((mode) => Object.hasOwn(raw.speed, mode)).map((mode) => ({
    modeId: mode,
    metres: metresOf(raw.index, String(raw.speed[mode])),
    hover: mode === 'fly' && raw.speed.hover === true,
    note: null,
  }));
}

/** A sense may carry a remark in brackets in the data: "120 ft. (unimpeded by magical darkness)". */
const REMARK_START = ' (';

function sensesOf(
  raw: RawMonster,
  text: MonsterText,
): { senses: MonsterSense[]; passivePerception: number } {
  const passivePerception = raw.senses.passive_perception;
  if (typeof passivePerception !== 'number') {
    throw new MonsterDataError(raw.index, 'has no passive Perception');
  }
  for (const key of Object.keys(raw.senses)) {
    if (key !== 'passive_perception' && !(SENSE_IDS as readonly string[]).includes(key)) {
      throw new MonsterDataError(raw.index, `has the unsupported sense "${key}"`);
    }
  }
  const given = SENSE_IDS.filter((sense) => Object.hasOwn(raw.senses, sense)).map((sense) => ({
    senseId: sense,
    distance: String(raw.senses[sense]),
  }));
  if (
    given.some(({ distance }) => distance.includes(REMARK_START)) !==
    (text.sensesNote !== null)
  ) {
    throw new MonsterDataError(
      raw.index,
      'has a remark on the senses in only one of the data and the Spanish text',
    );
  }
  const senses = given.map(({ senseId, distance }) => ({
    senseId,
    metres: metresOf(raw.index, distance.split(REMARK_START)[0] as string),
  }));
  return { senses, passivePerception };
}

function proficiencyBonuses(raw: RawMonster, prefix: string): Map<string, number> {
  return new Map(
    raw.proficiencies
      .filter(({ proficiency }) => proficiency.index.startsWith(prefix))
      .map(({ proficiency, value }) => [proficiency.index.slice(prefix.length), value]),
  );
}

function abilitiesOf(raw: RawMonster): MonsterAbility[] {
  const saves = proficiencyBonuses(raw, SAVING_THROW_PREFIX);
  return ABILITIES.map(([key, abilityId]) => {
    const score = raw[key] as number;
    const modifier = abilityModifier(score);
    return { abilityId, score, modifier, save: saves.get(abilityId) ?? modifier };
  });
}

function skillsOf(raw: RawMonster, glossary: Glossary): MonsterSkill[] {
  for (const { proficiency } of raw.proficiencies) {
    if (
      !proficiency.index.startsWith(SKILL_PREFIX) &&
      !proficiency.index.startsWith(SAVING_THROW_PREFIX)
    ) {
      throw new MonsterDataError(
        raw.index,
        `has the unsupported proficiency "${proficiency.index}"`,
      );
    }
  }
  return [...proficiencyBonuses(raw, SKILL_PREFIX)]
    .map(([skillId, bonus]) => ({
      skillId,
      bonus,
      name: translate(glossary, 'skills', skillId).name,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'es'))
    .map(({ skillId, bonus }) => ({ skillId, bonus }));
}

/** The types of damage in the order of the profile, then the notes the data gives instead. */
function damageOf(list: readonly string[], glossary: Glossary): MonsterDamageModifier[] {
  const types = DAMAGE_TYPE_IDS.filter((id) => list.includes(id)).map((damageTypeId) => ({
    damageTypeId,
  }));
  const notes = list
    .filter((entry) => !isDamageType(entry))
    .map((entry) => ({ note: translate(glossary, 'monsterNotes', entry).name }));
  return [...types, ...notes];
}

function conditionsOf(raw: RawMonster, glossary: Glossary): MonsterConditionImmunity[] {
  for (const { index } of raw.condition_immunities) {
    if (!(CONDITION_IDS as readonly string[]).includes(index)) {
      throw new MonsterDataError(raw.index, `has the unsupported condition "${index}"`);
    }
  }
  return CONDITION_IDS.flatMap((conditionId) =>
    raw.condition_immunities
      .filter(({ index }) => index === conditionId)
      .map(({ note }) => ({
        conditionId,
        note: note === undefined ? null : translate(glossary, 'monsterNotes', note).name,
      })),
  );
}

/** Lowercase words of the text, padded with spaces: "Thieves' Cant" is " thieves cant ". */
function wordsOf(text: string): string {
  const letters = text.toLowerCase().replaceAll(/['’]/g, '');
  return ` ${Array.from(letters.matchAll(/[a-z]+/g), ([word]) => word).join(' ')} `;
}

/** The languages the English text names, in the order it names them: "deep-speech" is "Deep Speech". */
export function languageIdsIn(text: string, languageIds: readonly string[]): string[] {
  const words = wordsOf(text);
  return languageIds
    .map((id) => ({ id, at: words.indexOf(` ${id.split('-').join(' ')} `) }))
    .filter(({ at }) => at !== -1)
    .sort((a, b) => a.at - b.at)
    .map(({ id }) => id);
}

const entriesOf = (entries: readonly MonsterEntryText[], glossary: Glossary): MonsterEntry[] =>
  entries.map(({ name, description }) => ({
    name,
    description,
    attack: attackFrom(description, glossary),
    save: saveFrom(description, glossary),
  }));

const MULTIATTACK_NAME = 'Ataque múltiple';

function legendaryOf(text: MonsterText, glossary: Glossary): MonsterLegendaryActions | null {
  return text.legendary === null
    ? null
    : {
        description: text.legendary.description,
        actions: entriesOf(text.legendary.actions, glossary),
      };
}

function initiativeOf(raw: RawMonster, fixes: ClassFixes): Monster['initiative'] {
  if (!Object.hasOwn(fixes.monsterInitiatives, raw.index)) {
    throw new MonsterDataError(raw.index, 'has no initiative in the fix data');
  }
  const [modifier, score] = fixes.monsterInitiatives[raw.index] as readonly [number, number];
  return { modifier, score };
}

function gearOf(raw: RawMonster, text: MonsterText): string[] {
  if ((raw.gear !== undefined) === (text.gear.length === 0)) {
    throw new MonsterDataError(raw.index, 'has gear in only one of the data and the Spanish text');
  }
  return [...text.gear];
}

export function mapMonster(
  raw: RawMonster,
  languageIds: readonly string[],
  glossary: Glossary,
  fixes: ClassFixes,
): Monster {
  const text = translate(glossary, 'monsters', raw.index);
  const { type, swarmSize } = typeOf(raw);
  const { senses, passivePerception } = sensesOf(raw, text);
  return {
    id: raw.index,
    name: text.name,
    sizes: sizesOf(raw),
    type,
    swarmSize,
    tags: [...text.tags],
    alignment: text.alignment,
    armorClass: (raw.armor_class[0] as { value: number }).value,
    initiative: initiativeOf(raw, fixes),
    hitPoints: { average: raw.hit_points, formula: raw.hit_points_roll },
    speeds: speedsOf(raw, fixes),
    abilities: abilitiesOf(raw),
    skills: skillsOf(raw, glossary),
    damageVulnerabilities: damageOf(raw.damage_vulnerabilities, glossary),
    damageResistances: damageOf(raw.damage_resistances, glossary),
    damageImmunities: damageOf(raw.damage_immunities, glossary),
    conditionImmunities: conditionsOf(raw, glossary),
    gear: gearOf(raw, text),
    senses,
    sensesNote: text.sensesNote,
    passivePerception,
    languages: {
      languageIds: languageIdsIn(raw.languages, languageIds),
      description: text.languages,
    },
    challenge: {
      rating: raw.challenge_rating,
      xp: raw.xp,
      xpInLair: raw.xp_in_lair ?? null,
    },
    proficiencyBonus: raw.proficiency_bonus,
    traits: entriesOf(text.traits, glossary),
    actions: entriesOf(text.actions, glossary),
    attacksPerAction: attacksPerActionFrom(
      text.actions.find(({ name }) => name === MULTIATTACK_NAME)?.description,
    ),
    bonusActions: entriesOf(text.bonusActions, glossary),
    reactions: entriesOf(text.reactions, glossary),
    legendaryActions: legendaryOf(text, glossary),
  };
}

/**
 * The monsters of the SRD as the data should list them: without the forms it lists apart, and
 * with the stat blocks it lacks.
 */
export function monsterSources(raw: readonly RawMonster[], fixes: ClassFixes): RawMonster[] {
  const kept = raw.filter(({ index }) => !Object.hasOwn(fixes.monsterForms, index));
  const keptIds = new Set(kept.map(({ index }) => index));
  const added = Object.entries(fixes.monsterRecords).map(([id, record]) => {
    if (record.index !== id) {
      throw new MonsterDataError(id, `is filed as the record "${record.index}"`);
    }
    if (keptIds.has(id)) {
      throw new MonsterDataError(id, 'is in the data and in the fix records');
    }
    return record;
  });
  return [...kept, ...added];
}

/** Every monster of the SRD, by id. */
export function mapMonsters(
  raw: readonly RawMonster[],
  languageIds: readonly string[],
  glossary: Glossary,
  fixes: ClassFixes,
): Monster[] {
  return monsterSources(raw, fixes)
    .map((source) => mapMonster(source, languageIds, glossary, fixes))
    .sort((a, b) => a.id.localeCompare(b.id, 'en'));
}

/** The upper challenge rating of each group of monsters kept in a file of its own. */
export const MONSTER_FILE_LIMITS: readonly number[] = [0.5, 2, 5, 30];

export const monsterFileName = (index: number): string => `monsters-${index + 1}`;

/** The monsters of each file, by file name, in the order given. */
export function splitMonsters(monsters: readonly Monster[]): Record<string, Monster[]> {
  const files: Record<string, Monster[]> = Object.fromEntries(
    MONSTER_FILE_LIMITS.map((_, index) => [monsterFileName(index), []]),
  );
  for (const monster of monsters) {
    const index = MONSTER_FILE_LIMITS.findIndex((limit) => monster.challenge.rating <= limit);
    if (index === -1) {
      throw new MonsterDataError(monster.id, 'has a challenge rating beyond the last file');
    }
    (files[monsterFileName(index)] as Monster[]).push(monster);
  }
  return files;
}

/** What a list of monsters needs without opening the stat blocks. */
export function mapMonsterIndex(monsters: readonly Monster[]): MonsterIndexEntry[] {
  return monsters.map(({ id, name, challenge, type, sizes, swarmSize }) => ({
    id,
    name,
    challengeRating: challenge.rating,
    type,
    sizes,
    swarmSize,
  }));
}

/** Refuses Spanish text or fix data for a monster or a note the data does not have: it changed. */
export function assertMonsterTextsUsed(
  raw: readonly RawMonster[],
  glossary: Glossary,
  fixes: ClassFixes,
): void {
  const sources = monsterSources(raw, fixes);
  const ids = new Set(sources.map(({ index }) => index));
  for (const id of Object.keys(glossary.monsters)) {
    if (!ids.has(id)) {
      throw new Error(`The Spanish text of monster "${id}" matches no monster`);
    }
  }
  const dataIds = new Set(raw.map(({ index }) => index));
  for (const [table, entries] of [
    ['initiative', fixes.monsterInitiatives],
    ['speeds', fixes.monsterSpeeds],
  ] as const) {
    for (const id of Object.keys(entries)) {
      if (!ids.has(id)) {
        throw new Error(`The ${table} fix of "${id}" matches no monster`);
      }
    }
  }
  for (const [form, monsterId] of Object.entries(fixes.monsterForms)) {
    if (!dataIds.has(form)) {
      throw new Error(`The form fix of "${form}" matches no monster of the data`);
    }
    if (!Object.hasOwn(fixes.monsterRecords, monsterId)) {
      throw new Error(`The form "${form}" belongs to "${monsterId}", which has no record`);
    }
  }
  const notes = new Set<string | undefined>(
    sources.flatMap((source) => [
      ...source.damage_vulnerabilities,
      ...source.damage_resistances,
      ...source.damage_immunities,
      ...source.condition_immunities.map(({ note }) => note),
    ]),
  );
  for (const note of Object.keys(glossary.monsterNotes)) {
    if (!notes.has(note)) {
      throw new Error(`The Spanish text of the note "${note}" matches no monster`);
    }
  }
}
