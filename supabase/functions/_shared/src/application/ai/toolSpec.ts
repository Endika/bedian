// Generated from src/application/ai/toolSpec.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { MAX_SIDE } from '../../domain/board/GridMap.ts';

export const MAX_TEXT_LENGTH = 200;
export const MAX_LIST_ITEMS = 30;
export const MAX_AMOUNT = 10_000;
export const MAX_QUANTITY = 999;

const LAST_COORDINATE = MAX_SIDE - 1;

export type ArgSpec = { description: string; required: boolean } & (
  | { type: 'id' }
  | { type: 'text'; maxLength: number }
  | { type: 'integer'; min: number; max: number }
  | { type: 'boolean' }
  | { type: 'enum'; values: readonly string[] }
  | { type: 'dice' }
  | { type: 'ids'; maxItems: number }
);

export type GmTool = {
  name: string;
  /** For the model: what the tool does and when to use it. */
  description: string;
  args: Readonly<Record<string, ArgSpec>>;
  /** Groups of optional arguments of which a call sends exactly one, whole. */
  exactlyOne?: readonly (readonly string[])[];
  /** By argument, the ones it already settles: they are left out of a call that sends it. */
  settles?: Readonly<Record<string, readonly string[]>>;
};

export type ArgValue = string | number | boolean | string[];

/** A call the model asked for, as the provider hands it over. */
export type RawToolCall = { id: string; name: string; arguments: unknown };

/** A call that fits its tool's schema; optional arguments that were not sent are absent. */
export type ToolCall = { id: string; name: string; args: Readonly<Record<string, ArgValue>> };

export type ToolCallVerdict =
  { ok: true; call: ToolCall } | { ok: false; callId: string; error: string };

export const id = (description: string, required = true): ArgSpec => ({
  type: 'id',
  description,
  required,
});
export const text = (description: string, maxLength: number, required = true): ArgSpec => ({
  type: 'text',
  maxLength,
  description,
  required,
});
export const integer = (
  description: string,
  min: number,
  max: number,
  required = true,
): ArgSpec => ({
  type: 'integer',
  min,
  max,
  description,
  required,
});
export const coordinate = (axis: string, required = true): ArgSpec =>
  integer(`Grid ${axis}, counted from 0`, 0, LAST_COORDINATE, required);
export const flag = (description: string, required = false): ArgSpec => ({
  type: 'boolean',
  description,
  required,
});
export const oneOf = (
  values: readonly string[],
  description: string,
  required = false,
): ArgSpec => ({ type: 'enum', values, description, required });
export const ids = (description: string, maxItems: number, required = true): ArgSpec => ({
  type: 'ids',
  maxItems,
  description,
  required,
});
export const DICE: ArgSpec = {
  type: 'dice',
  description: 'Dice notation such as 1d20+3',
  required: true,
};
export const ABILITIES = ['str', 'dex', 'con', 'int', 'wis', 'cha'] as const;
/** The damage types of the rules by their ids, which is how the defences of a creature name them. */
export const DAMAGE_TYPES = [
  'acid',
  'bludgeoning',
  'cold',
  'fire',
  'force',
  'lightning',
  'necrotic',
  'piercing',
  'poison',
  'psychic',
  'radiant',
  'slashing',
  'thunder',
] as const;
export const MAX_DICE_TEXT = 40;
