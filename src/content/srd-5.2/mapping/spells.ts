import type {
  Spell,
  SpellLevel,
  SpellSchool,
  SpellSchoolInfo,
} from '../../../domain/rules/RuleProfile.ts';
import { type Glossary, translate } from './glossary.ts';
import type { RawSpell, RawTerm } from './raw.ts';
import { feetToMeters, formatDecimal, milesToKilometers } from './units.ts';

/** Spells of a higher level are out of scope: a character reaches level 3 spells by class level 5. */
export const MAX_SPELL_LEVEL = 3;

const SPELL_LEVELS: readonly SpellLevel[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

const SCHOOLS: readonly SpellSchool[] = [
  'abjuration',
  'conjuration',
  'divination',
  'enchantment',
  'evocation',
  'illusion',
  'necromancy',
  'transmutation',
];

export class SpellDataError extends Error {
  constructor(spellId: string, problem: string) {
    super(`Spell "${spellId}" ${problem}`);
    this.name = 'SpellDataError';
  }
}

const isSchool = (value: string): value is SpellSchool =>
  (SCHOOLS as readonly string[]).includes(value);

export function mapSpellSchools(raw: readonly RawTerm[], glossary: Glossary): SpellSchoolInfo[] {
  return raw.map(({ index }) => {
    if (!isSchool(index)) {
      throw new Error(`Unsupported spell school "${index}"`);
    }
    return { id: index, name: translate(glossary, 'spellSchools', index).name };
  });
}

/** Splits the data into the spells the profile keeps and those above the level cap. */
export function partitionSpells(raw: readonly RawSpell[]): {
  readonly kept: readonly RawSpell[];
  readonly skipped: readonly RawSpell[];
} {
  return {
    kept: raw.filter(({ level }) => level <= MAX_SPELL_LEVEL),
    skipped: raw.filter(({ level }) => level > MAX_SPELL_LEVEL),
  };
}

function toLevel(raw: RawSpell): SpellLevel {
  const level = SPELL_LEVELS.find((candidate) => candidate === raw.level);
  if (level === undefined) {
    throw new SpellDataError(raw.index, `has an unsupported level ${raw.level}`);
  }
  return level;
}

const PLAIN_CASTING_TIMES: Readonly<Record<string, string>> = {
  Action: 'Acción',
  'Bonus Action': 'Acción adicional',
  Reaction: 'Reacción',
};

const TIME_UNITS: Readonly<Record<string, readonly [string, string]>> = {
  round: ['asalto', 'asaltos'],
  minute: ['minuto', 'minutos'],
  hour: ['hora', 'horas'],
  day: ['día', 'días'],
};

/** "10 minutes" as "10 minutos"; null when the text is not a plain span of time. */
function translateSpan(text: string): string | null {
  const match = /^(\d+) (round|minute|hour|day)s?$/.exec(text);
  if (match === null) {
    return null;
  }
  const amount = Number(match[1]);
  const [singular, plural] = TIME_UNITS[match[2] as string] as readonly [string, string];
  return `${amount} ${amount === 1 ? singular : plural}`;
}

function castingTime(raw: RawSpell, override: string | undefined): string {
  const plain = PLAIN_CASTING_TIMES[raw.casting_time] ?? translateSpan(raw.casting_time);
  if (plain === null && override === undefined) {
    throw new SpellDataError(
      raw.index,
      `needs its casting time in Spanish for "${raw.casting_time}"`,
    );
  }
  if (plain !== null && override !== undefined) {
    throw new SpellDataError(
      raw.index,
      'has a casting time in Spanish that the data does not need',
    );
  }
  return (plain ?? override) as string;
}

const SPECIAL_RANGES: Readonly<Record<string, string>> = {
  Self: 'Lanzador',
  Touch: 'Toque',
  Unlimited: 'Ilimitado',
};

function range(raw: RawSpell): string {
  const special = SPECIAL_RANGES[raw.range];
  if (special !== undefined) {
    return special;
  }
  const match = /^(\d+) (feet|mile)s?$/.exec(raw.range);
  if (match === null) {
    throw new SpellDataError(raw.index, `has an unsupported range "${raw.range}"`);
  }
  const amount = Number(match[1]);
  return match[2] === 'feet'
    ? `${formatDecimal(feetToMeters(amount))} m`
    : `${formatDecimal(milesToKilometers(amount))} km`;
}

const SPECIAL_DURATIONS: Readonly<Record<string, string>> = {
  Instantaneous: 'Instantáneo',
  'Until dispelled': 'Hasta que sea disipado',
  'Until dispelled or triggered': 'Hasta que sea disipado o se active',
};

function duration(raw: RawSpell): string {
  const special = SPECIAL_DURATIONS[raw.duration];
  if (special !== undefined) {
    return special;
  }
  const limited = /^up to (.+)/i.exec(raw.duration);
  const span = translateSpan(limited?.[1] ?? raw.duration);
  if (span === null) {
    throw new SpellDataError(raw.index, `has an unsupported duration "${raw.duration}"`);
  }
  if (limited === null) {
    if (raw.concentration) {
      throw new SpellDataError(raw.index, 'needs concentration but its duration has no limit');
    }
    return span;
  }
  return `${raw.concentration ? 'Concentración, hasta' : 'Hasta'} ${span}`;
}

function material(raw: RawSpell, text: string | undefined): string | null {
  const needed = raw.components.includes('M');
  if (needed !== (text !== undefined)) {
    throw new SpellDataError(
      raw.index,
      needed ? 'has no material in Spanish' : 'has a material in Spanish it does not need',
    );
  }
  return text ?? null;
}

export function mapSpell(raw: RawSpell, glossary: Glossary): Spell {
  const text = translate(glossary, 'spells', raw.index);
  const school = raw.school.index;
  if (!isSchool(school)) {
    throw new SpellDataError(raw.index, `has an unsupported school "${school}"`);
  }
  return {
    id: raw.index,
    name: text.name,
    level: toLevel(raw),
    school,
    classes: raw.classes.map(({ index }) => index),
    castingTime: castingTime(raw, text.castingTime),
    range: range(raw),
    components: {
      verbal: raw.components.includes('V'),
      somatic: raw.components.includes('S'),
      material: material(raw, text.material),
    },
    duration: duration(raw),
    concentration: raw.concentration,
    ritual: raw.ritual,
    description: text.description,
    higherLevel: text.higherLevel ?? null,
  };
}

/** The spells up to the level cap, by level and then id. */
export function mapSpells(raw: readonly RawSpell[], glossary: Glossary): Spell[] {
  return partitionSpells(raw)
    .kept.map((spell) => mapSpell(spell, glossary))
    .sort((a, b) => a.level - b.level || a.id.localeCompare(b.id, 'en'));
}

/**
 * Refuses a Spanish text of a spell the profile does not have: the data changed or the glossary
 * holds a spell of a level that is out of scope.
 */
export function assertSpellTextsUsed(raw: readonly RawSpell[], glossary: Glossary): void {
  const kept = new Set(partitionSpells(raw).kept.map(({ index }) => index));
  for (const id of Object.keys(glossary.spells)) {
    if (!kept.has(id)) {
      throw new Error(`The Spanish text of spell "${id}" matches no spell up to level 3`);
    }
  }
}
