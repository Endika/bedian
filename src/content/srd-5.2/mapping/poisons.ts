import type { Poison, PoisonType, PoisonTypeId } from '../../../domain/rules/RuleProfile.ts';
import { type Glossary, translate } from './glossary.ts';
import type { RawPoison } from './raw.ts';

export class PoisonDataError extends Error {
  constructor(poisonId: string, problem: string) {
    super(`Poison "${poisonId}" ${problem}`);
    this.name = 'PoisonDataError';
  }
}

const TYPES: readonly PoisonTypeId[] = ['contact', 'ingested', 'inhaled', 'injury'];

const isType = (value: string): value is PoisonTypeId =>
  (TYPES as readonly string[]).includes(value);

export function mapPoisonTypes(glossary: Glossary): PoisonType[] {
  return TYPES.map((id) => ({ id, name: translate(glossary, 'poisonTypes', id).name }));
}

export function mapPoison(raw: RawPoison, glossary: Glossary): Poison {
  const text = translate(glossary, 'poisons', raw.index);
  if (!isType(raw.type)) {
    throw new PoisonDataError(raw.index, `has an unsupported type "${raw.type}"`);
  }
  return {
    id: raw.index,
    name: text.name,
    type: raw.type,
    cost: { currencyId: 'gp', amount: raw.cost },
    description: text.description,
  };
}

/** Every poison, by id. */
export function mapPoisons(raw: readonly RawPoison[], glossary: Glossary): Poison[] {
  return raw
    .map((poison) => mapPoison(poison, glossary))
    .sort((a, b) => a.id.localeCompare(b.id, 'en'));
}

/** Refuses a Spanish text of a poison the data does not have: the data changed. */
export function assertPoisonTextsUsed(raw: readonly RawPoison[], glossary: Glossary): void {
  const ids = new Set(raw.map(({ index }) => index));
  for (const id of Object.keys(glossary.poisons)) {
    if (!ids.has(id)) {
      throw new Error(`The Spanish text of poison "${id}" matches no poison`);
    }
  }
  for (const id of Object.keys(glossary.poisonTypes)) {
    if (!isType(id)) {
      throw new Error(`The Spanish text of poison type "${id}" matches no poison type`);
    }
  }
}
