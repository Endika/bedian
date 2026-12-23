// Generated from src/application/ai/validateToolCall.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { isCleanText } from '../../domain/board/cleanText.ts';
import { MAX_ID_LENGTH } from '../../domain/board/GridMap.ts';
import type { DiceSpecError } from '../../domain/dice/DiceSpecError.ts';
import { parseDiceSpec } from '../../domain/dice/parseDiceSpec.ts';
import { isObject } from '../../domain/shared/schema.ts';
import {
  type ArgSpec,
  type ArgValue,
  type GmTool,
  MAX_TEXT_LENGTH,
  type RawToolCall,
  type ToolCallVerdict,
} from './toolSpec.ts';

const cleanString = (value: unknown, maxLength: number): string | null =>
  typeof value === 'string' &&
  value.trim() !== '' &&
  value.trim().length <= maxLength &&
  isCleanText(value)
    ? value.trim()
    : null;

/** The value if it fits the spec, otherwise a description of what was expected. */
function readArg(value: unknown, spec: ArgSpec): { value: ArgValue } | { expected: string } {
  switch (spec.type) {
    case 'id': {
      const read = cleanString(value, MAX_ID_LENGTH);
      return read === null
        ? { expected: `a non-empty id of at most ${MAX_ID_LENGTH} characters` }
        : { value: read };
    }
    case 'text': {
      const read = cleanString(value, spec.maxLength);
      return read === null
        ? { expected: `a non-empty text of at most ${spec.maxLength} characters` }
        : { value: read };
    }
    case 'integer':
      return Number.isInteger(value) &&
        (value as number) >= spec.min &&
        (value as number) <= spec.max
        ? { value: value as number }
        : { expected: `an integer from ${spec.min} to ${spec.max}` };
    case 'boolean':
      return typeof value === 'boolean' ? { value } : { expected: 'true or false' };
    case 'enum': {
      const read = spec.values.find((allowed) => allowed === value);
      return read === undefined
        ? { expected: `one of ${spec.values.join(', ')}` }
        : { value: read };
    }
    case 'dice':
      if (typeof value !== 'string') return { expected: 'valid dice notation such as 1d20+3' };
      try {
        parseDiceSpec(value);
        return { value };
      } catch (error) {
        return {
          expected: `valid dice notation such as 1d20+3 (${(error as DiceSpecError).reason})`,
        };
      }
    case 'scalar': {
      if (typeof value === 'boolean') return { value };
      if (Number.isFinite(value)) return { value: value as number };
      const read = cleanString(value, MAX_TEXT_LENGTH);
      return read === null
        ? { expected: 'a text, a finite number or true or false' }
        : { value: read };
    }
    case 'ids': {
      const items = Array.isArray(value)
        ? value.map((item) => cleanString(item, MAX_ID_LENGTH))
        : [];
      const fits =
        items.length >= 1 && items.length <= spec.maxItems && items.every((item) => item !== null);
      return fits
        ? { value: items as string[] }
        : { expected: `a list of 1 to ${spec.maxItems} ids` };
    }
  }
}

/** Whether the call sends the arguments of one group, all of them, and none of any other. */
function sendsOneWholeGroup(
  groups: readonly (readonly string[])[],
  args: Readonly<Record<string, ArgValue>>,
): boolean {
  const sent = groups.filter((group) => group.some((name) => Object.hasOwn(args, name)));
  return (
    sent.length === 1 && (sent[0] as readonly string[]).every((name) => Object.hasOwn(args, name))
  );
}

/**
 * Checks a call against the catalogue. The error names the tool and the first problem and is meant
 * to be sent back to the model so that it can try again.
 */
export function validateToolCall(call: RawToolCall, catalogue: readonly GmTool[]): ToolCallVerdict {
  const refuse = (error: string): ToolCallVerdict => ({ ok: false, callId: call.id, error });
  const tool = catalogue.find((candidate) => candidate.name === call.name);
  if (!tool) return refuse(`unknown tool "${call.name}"`);
  const sent = call.arguments ?? {};
  if (!isObject(sent)) return refuse(`${tool.name}: arguments must be an object`);
  const extra = Object.keys(sent).find((key) => !Object.hasOwn(tool.args, key));
  if (extra !== undefined) return refuse(`${tool.name}: unexpected argument "${extra}"`);
  const args: Record<string, ArgValue> = {};
  for (const [name, spec] of Object.entries(tool.args)) {
    if (!Object.hasOwn(sent, name) || sent[name] === undefined) {
      if (spec.required) return refuse(`${tool.name}: missing argument "${name}"`);
      continue;
    }
    const read = readArg(sent[name], spec);
    if ('expected' in read) return refuse(`${tool.name}: "${name}" must be ${read.expected}`);
    args[name] = read.value;
  }
  if (tool.exactlyOne && !sendsOneWholeGroup(tool.exactlyOne, args)) {
    const options = tool.exactlyOne.map((group) => group.map((name) => `"${name}"`).join(' and '));
    return refuse(`${tool.name}: send ${options.join(' or ')}, not a mix`);
  }
  return { ok: true, call: { id: call.id, name: tool.name, args } };
}
