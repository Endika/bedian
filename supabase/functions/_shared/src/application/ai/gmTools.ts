// Generated from src/application/ai/gmTools.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { isCleanText } from '../../domain/board/cleanText.ts';
import { MAX_ID_LENGTH, MAX_LABEL_LENGTH, MAX_SIDE, TOKEN_SIDES } from '../../domain/board/GridMap.ts';
import type { DiceSpecError } from '../../domain/dice/DiceSpecError.ts';
import { parseDiceSpec } from '../../domain/dice/parseDiceSpec.ts';

export const MAX_TEXT_LENGTH = 200;
export const MAX_LIST_ITEMS = 30;
export const MAX_AMOUNT = 10_000;
export const MAX_XP = 1_000_000;
export const MAX_QUANTITY = 999;

const LAST_COORDINATE = MAX_SIDE - 1;

export type ArgSpec = { description: string; required: boolean } & (
  | { type: 'id' }
  | { type: 'text'; maxLength: number }
  | { type: 'integer'; min: number; max: number }
  | { type: 'boolean' }
  | { type: 'enum'; values: readonly string[] }
  | { type: 'dice' }
  | { type: 'scalar' }
  | { type: 'ids'; maxItems: number }
);

export type GmTool = {
  name: string;
  /** For the model: what the tool does and when to use it. */
  description: string;
  args: Readonly<Record<string, ArgSpec>>;
  /** Groups of optional arguments of which a call sends exactly one, whole. */
  exactlyOne?: readonly (readonly string[])[];
};

export type ArgValue = string | number | boolean | string[];

/** A call the model asked for, as the provider hands it over. */
export type RawToolCall = { id: string; name: string; arguments: unknown };

/** A call that fits its tool's schema; optional arguments that were not sent are absent. */
export type ToolCall = { id: string; name: string; args: Readonly<Record<string, ArgValue>> };

export type ToolCallVerdict =
  | { ok: true; call: ToolCall }
  | { ok: false; callId: string; error: string };

const id = (description: string, required = true): ArgSpec => ({
  type: 'id',
  description,
  required,
});
const text = (description: string, maxLength: number, required = true): ArgSpec => ({
  type: 'text',
  maxLength,
  description,
  required,
});
const integer = (description: string, min: number, max: number, required = true): ArgSpec => ({
  type: 'integer',
  min,
  max,
  description,
  required,
});
const coordinate = (axis: string, required = true): ArgSpec =>
  integer(`Grid ${axis}, counted from 0`, 0, LAST_COORDINATE, required);
const visibility: ArgSpec = {
  type: 'enum',
  values: ['public', 'gm', 'self'],
  description: 'Who sees the result; defaults to public',
  required: false,
};

const WALKING =
  'Move a token, to a cell with "x" and "y" or beside another token with "near" (send one of the two). The server finds the nearest free cell beside "near" and the way there. The move follows the movement rules and is refused if it is not allowed.';
const REPOSITIONING =
  ' Send "free": true, with "x" and "y", only to reposition a token that stands where it should not (for example in rock after a change of map): it is put on that cell with no walk, no cost and no walls in the way, as long as the cell is free ground a creature can stand on. It is for repositioning, never for normal movement.';

/** The fourteen tools the game master may use; humans and the AI go through the same ones. */
export const GM_TOOLS: readonly GmTool[] = [
  {
    name: 'move_token',
    description: `${WALKING}${REPOSITIONING}`,
    args: {
      tokenId: id('The token to move'),
      x: coordinate('column', false),
      y: coordinate('row', false),
      near: id('The token to stand beside, instead of "x" and "y"', false),
      free: {
        type: 'boolean',
        description:
          'True to reposition the token on "x" and "y" ignoring walls and distance; needs "x" and "y"',
        required: false,
      },
    },
    exactlyOne: [['x', 'y'], ['near']],
  },
  {
    name: 'request_roll',
    description:
      'Ask a character to roll dice, for example a check or a saving throw, and wait for the result.',
    args: {
      characterId: id('The character who rolls'),
      dice: { type: 'dice', description: 'Dice notation such as 1d20+3', required: true },
      reason: text('What the roll is for, for example "Stealth check"', MAX_TEXT_LENGTH),
      visibility,
    },
  },
  {
    name: 'roll_passive',
    description: 'Roll dice yourself for something the characters should not see being rolled.',
    args: {
      dice: { type: 'dice', description: 'Dice notation such as 1d20+3', required: true },
      reason: text('What the roll is for', MAX_TEXT_LENGTH),
      visibility,
    },
  },
  {
    name: 'apply_damage',
    description: 'Subtract hit points from a token.',
    args: {
      tokenId: id('The token that is hurt'),
      amount: integer('Hit points lost', 1, MAX_AMOUNT),
      damageType: text('For example "fire"', MAX_LABEL_LENGTH, false),
    },
  },
  {
    name: 'heal',
    description: 'Give hit points back to a token, never beyond its maximum.',
    args: {
      tokenId: id('The token that is healed'),
      amount: integer('Hit points back', 1, MAX_AMOUNT),
    },
  },
  {
    name: 'update_sheet',
    description: 'Change one field of a character sheet, for example a condition or a note.',
    args: {
      characterId: id('The character whose sheet changes'),
      field: text('The field to change', MAX_LABEL_LENGTH),
      value: { type: 'scalar', description: 'The new value', required: true },
    },
  },
  {
    name: 'spawn_token',
    description: 'Put a new token on the board.',
    args: {
      side: {
        type: 'enum',
        values: TOKEN_SIDES,
        description: 'Whose side it is on',
        required: true,
      },
      label: text('The name shown on the board', MAX_LABEL_LENGTH),
      x: coordinate('column'),
      y: coordinate('row'),
      monsterId: id('The compendium monster it is made from', false),
      hidden: {
        type: 'boolean',
        description: 'Keep it hidden from the players until revealed',
        required: false,
      },
    },
  },
  {
    name: 'remove_token',
    description: 'Take a token off the board, for example a defeated foe.',
    args: { tokenId: id('The token to remove') },
  },
  {
    name: 'reveal',
    description: 'Show a hidden token to the players.',
    args: { tokenId: id('The hidden token to show') },
  },
  {
    name: 'start_combat',
    description: 'Begin combat and roll initiative for the tokens that take part.',
    args: {
      tokenIds: {
        type: 'ids',
        maxItems: MAX_LIST_ITEMS,
        description: 'The fighters',
        required: true,
      },
    },
  },
  { name: 'end_combat', description: 'End the combat that is running.', args: {} },
  {
    name: 'go_to_place',
    description:
      'Take the party to another place of the dossier that has a map: the table plays on that place from the next turn and the party tokens come along. Refused when the place has no map. Move no tokens in the same turn after it.',
    args: { placeId: id('The id of the place in the dossier') },
  },
  {
    name: 'grant_xp',
    description: 'Give experience points to characters.',
    args: {
      amount: integer('Experience points each one gets', 1, MAX_XP),
      characterIds: {
        type: 'ids',
        maxItems: MAX_LIST_ITEMS,
        description: 'Who gets it; the whole party when omitted',
        required: false,
      },
    },
  },
  {
    name: 'give_item',
    description: 'Put an item from the compendium in a character inventory.',
    args: {
      characterId: id('The character who receives it'),
      itemId: id('The compendium item'),
      quantity: integer('How many; one when omitted', 1, MAX_QUANTITY, false),
    },
  },
];

/** The tools the server carries out today, the only ones the game master is offered: the others wait for the combat engine. */
export const GM_TOOLS_IN_PLAY: readonly GmTool[] = GM_TOOLS.filter(
  (tool) =>
    tool.name === 'move_token' ||
    tool.name === 'request_roll' ||
    tool.name === 'reveal' ||
    tool.name === 'go_to_place',
);

/** What a companion of the party may do: move itself and roll for itself, nothing of the game master's. */
export const COMPANION_TOOLS: readonly GmTool[] = GM_TOOLS.filter(
  (tool) => tool.name === 'move_token' || tool.name === 'request_roll',
).map((tool) => {
  const { free: _repositioning, ...args } = tool.args;
  return tool.name === 'move_token' ? { ...tool, description: WALKING, args } : tool;
});

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value instanceof Object && !Array.isArray(value);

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
  if (!isRecord(sent)) return refuse(`${tool.name}: arguments must be an object`);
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
