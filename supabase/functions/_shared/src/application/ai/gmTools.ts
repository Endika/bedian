// Generated from src/application/ai/gmTools.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { AREA_SHAPES, MAX_AREA_FEET } from '../../domain/board/areaCells.ts';
import { isCleanText } from '../../domain/board/cleanText.ts';
import { MAX_ID_LENGTH, MAX_LABEL_LENGTH, MAX_SIDE, TOKEN_SIDES } from '../../domain/board/GridMap.ts';
import type { DiceSpecError } from '../../domain/dice/DiceSpecError.ts';
import { parseDiceSpec } from '../../domain/dice/parseDiceSpec.ts';
import { MAX_DAY, MAX_JOURNEY_DAYS } from '../../domain/mechanics/RestPolicy.ts';
import {
  MAX_HOMEBREW_CHARGES,
  MAX_HOMEBREW_NAME,
  MAX_HOMEBREW_TEXT,
} from '../character/sheet/homebrewDraft.ts';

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
  { ok: true; call: ToolCall } | { ok: false; callId: string; error: string };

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

const MAX_ROLL_REASON = 80;
const MAX_ENTRY = 80;
const MAX_DAMAGE = 40;
const MAX_TARGETS = 20;
const ABILITIES = ['str', 'dex', 'con', 'int', 'wis', 'cha'] as const;
const ECONOMY: ArgSpec = {
  type: 'enum',
  values: ['action', 'bonus', 'reaction'],
  description: 'What it spends; the action when omitted',
  required: false,
};

const WALKING =
  'Move a token, to a cell with "x" and "y" or beside another token with "near" (send one of the two). The server finds the nearest free cell beside "near" and the way there. The move follows the movement rules and is refused if it is not allowed. In a combat, walking out of the reach of a hostile creature that can still react provokes its opportunity attack unless the token has disengaged: the attack is made on the way, and a token that drops stops where it was hit.';
const REPOSITIONING =
  ' Send "free": true, with "x" and "y", only to reposition a token that stands where it should not (for example in rock after a change of map): it is put on that cell with no walk, no cost and no walls in the way, as long as the cell is free ground a creature can stand on. It is for repositioning, never for normal movement.';

/** The tools the game master may use; humans and the AI go through the same ones. */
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
    name: 'search',
    description:
      'A token looks around on purpose: the server rolls a Perception check, d20 plus the bonus of the character, and answers the total and whether it found something. In a combat it spends the action of the turn. Finding nothing is no proof that there is nothing: when the answer says nothing was found, narrate only that the character finds nothing. What is found is listed in the scene from the next turn on; never invent it.',
    args: { tokenId: id('The token that looks') },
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
    description:
      'Subtract hit points from a token, for damage that no attack or saving throw of a combat deals (a trap, a fall, fire), with the amount already worked out: resistances are not applied again. A character that drops to 0 is dying and a creature that does is down.',
    args: {
      tokenId: id('The token that is hurt'),
      amount: integer('Hit points lost', 1, MAX_AMOUNT),
      damageType: text(
        'The kind of damage as one lowercase word, for example "fire"',
        MAX_LABEL_LENGTH,
        false,
      ),
    },
  },
  {
    name: 'heal',
    description:
      'Give hit points back to a token, never beyond its maximum. A creature at 0 hit points is on its feet again.',
    args: {
      tokenId: id('The token that is healed'),
      amount: integer('Hit points back', 1, MAX_AMOUNT),
    },
  },
  {
    name: 'set_condition',
    description: 'Put a condition on a token, or take it off, for example "poisoned" or "prone".',
    args: {
      tokenId: id('The token'),
      conditionId: id('The id of the condition, such as "poisoned"'),
      on: {
        type: 'boolean',
        description: 'True to put it on, false to take it off',
        required: true,
      },
    },
  },
  {
    name: 'stabilize',
    description:
      'Stabilise a character that is dying: it stays at 0 hit points and stops rolling death saves.',
    args: { tokenId: id('The dying character') },
  },
  {
    name: 'creature_roll',
    description:
      'Roll dice for a creature, signed with its token: a check, or anything else that is not an attack or a saving throw. The group is told what it was for only if it sees the creature.',
    args: {
      tokenId: id('The creature that rolls'),
      dice: { type: 'dice', description: 'Dice notation such as 1d20+3', required: true },
      reason: text('What the roll is for, for example "Stealth check"', MAX_ROLL_REASON),
      visibility: {
        type: 'enum',
        values: ['public', 'gm'],
        description: 'Who sees the result; defaults to public',
        required: false,
      },
    },
  },
  {
    name: 'attack',
    description:
      'Make an attack with a creature of the turn against another token: the server rolls to hit and for damage, applies the result and spends the action of the turn. Name the attack with "entry" (an action of its stat block) or "weaponId", or give "bonus", "damage", "damageType" and "range" for one that is in no list (a spell, a trick).',
    args: {
      tokenId: id('The creature that attacks, which must be of the turn'),
      targetId: id('The token that is attacked'),
      entry: text('The name of the action of its stat block, as it is listed', MAX_ENTRY, false),
      weaponId: id('The id of the weapon of its sheet', false),
      bonus: integer(
        'What the attack roll adds, for an attack that is in no list',
        -100,
        100,
        false,
      ),
      damage: text('The damage dice, such as 2d6+3, or a number', MAX_DAMAGE, false),
      damageType: text(
        'The damage type as one lowercase word, such as "fire"',
        MAX_LABEL_LENGTH,
        false,
      ),
      range: {
        type: 'enum',
        values: ['melee', 'ranged'],
        description: 'Whether it reaches 5 feet or as far as the map',
        required: false,
      },
      economy: ECONOMY,
    },
    exactlyOne: [['entry'], ['weaponId'], ['bonus', 'damage', 'damageType', 'range']],
  },
  {
    name: 'force_save',
    description:
      'Make creatures roll a saving throw against an effect of a creature of the turn: the damage is rolled once, each target rolls its own save, and a failure takes all of it (or the condition). Name the effect with "entry" (an action of its stat block), or give "abilityId" and "dc", and optionally "damage" with "damageType", "halfOnSuccess" and "conditionId". The targets are always the ones in "targetIds". To have the board draw where an effect of an area reaches, also give "areaShape", "areaX", "areaY" and "areaFeet" (a cone and a line, also "aimX" and "aimY", the cell they run towards), which only draws it.',
    args: {
      tokenId: id('The creature that causes the effect, which must be of the turn'),
      targetIds: { type: 'ids', maxItems: MAX_TARGETS, description: 'Who rolls', required: true },
      entry: text('The name of the action of its stat block, as it is listed', MAX_ENTRY, false),
      abilityId: {
        type: 'enum',
        values: ABILITIES,
        description: 'The ability of the save',
        required: false,
      },
      dc: integer('The difficulty class', 0, 100, false),
      damage: text('The damage dice on a failure, such as 8d6, or a number', MAX_DAMAGE, false),
      damageType: text(
        'The damage type as one lowercase word, such as "fire"',
        MAX_LABEL_LENGTH,
        false,
      ),
      halfOnSuccess: {
        type: 'boolean',
        description: 'True if a success takes half of the damage',
        required: false,
      },
      conditionId: id('The condition a failure gives', false),
      areaShape: {
        type: 'enum',
        values: AREA_SHAPES,
        description: 'The shape of the area, which a sphere and a cube are centred on its cell',
        required: false,
      },
      areaX: coordinate('column where the area is centred or starts', false),
      areaY: coordinate('row where the area is centred or starts', false),
      areaFeet: integer(
        'The radius of a sphere, the side of a cube, the length of a cone or a line, in feet',
        1,
        MAX_AREA_FEET,
        false,
      ),
      aimX: coordinate('column of the cell a cone or a line runs towards', false),
      aimY: coordinate('row of the cell a cone or a line runs towards', false),
      economy: ECONOMY,
    },
    exactlyOne: [['entry'], ['abilityId', 'dc']],
  },
  {
    name: 'take_action',
    description:
      'A creature of the turn takes an action that is not an attack: "dash" (more movement), "disengage", "dodge", or "stand" to get up from prone.',
    args: {
      tokenId: id('The creature, which must be of the turn'),
      action: {
        type: 'enum',
        values: ['dash', 'disengage', 'dodge', 'stand'],
        description: 'What it does',
        required: true,
      },
      economy: {
        type: 'enum',
        values: ['action', 'bonus'],
        description: 'What it spends; the action when omitted',
        required: false,
      },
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
    description:
      'Begin combat and roll initiative for the tokens that take part. With a combat running, the tokens are added to it and roll their own initiative.',
    args: {
      tokenIds: {
        type: 'ids',
        maxItems: MAX_LIST_ITEMS,
        description: 'The fighters',
        required: true,
      },
      surprised: {
        type: 'ids',
        maxItems: MAX_LIST_ITEMS,
        description: 'Those of the fighters that are surprised',
        required: false,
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
    name: 'rest',
    description:
      'Let the party rest, only when the players ask for it or agree to it and the place is safe. "long" is a night of sleep: it ends the day of the game, and everyone who rests recovers all their hit points and hit dice and loses a level of exhaustion. "short" is about an hour: it does not change the day, and then each character may spend hit dice, one at a time, which the server rolls. "sleepless" is a night with no sleep: it ends the day and gives nothing, and when the table asks for it every character that takes part rolls a Constitution saving throw, which the server rolls, and a failed one adds a level of exhaustion (you cannot turn that option on). For a journey of several days send "days" with "long" or "sleepless": the days go by one after another in one call, each with its night, and the journey stops before a night in which somebody could die of exhaustion (hunger, thirst or lack of sleep), so read in the result the day it reached. Send "interrupted": true when something stops the rest before it is over: a short rest then gives nothing and a long one only counts as a short one. The server decides who can rest and rolls every die: the day and the days of a journey are the only numbers you send. It is refused while a combat runs, while somebody is dying, when the day you send is over, and when somebody could die of exhaustion in the first night, which only the person who runs the table may decide.',
    args: {
      kind: {
        type: 'enum',
        values: ['short', 'long', 'sleepless'],
        description: 'The kind of rest',
        required: true,
      },
      day: integer('The day of the game, as the scene shows it', 1, MAX_DAY),
      days: integer(
        'For a journey, how many days go by; one when omitted. Not for a short or interrupted rest',
        1,
        MAX_JOURNEY_DAYS,
        false,
      ),
      interrupted: {
        type: 'boolean',
        description: 'True if something stops the rest before it is over; false when omitted',
        required: false,
      },
    },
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
  {
    name: 'give_homebrew',
    description:
      'Make a special item for one character of the party and give it to them: a treasure, a reward, or what somebody forges or enchants for them in the story. Only when the story has earned it, never just because a player asks for power, and one item at a time. It is made from a plain item of the rules ("baseItemId") and does at least one of: "attackBonus" or "damageDice" (only on a weapon), "armorBonus", "healingDice", "resistance", "advantageSkill", "advantageSave" or "words". Prefer an effect the rules can work out; "words" is for what they cannot, and then it says what happens, small and clear, with no bonus, damage or healing in it. To teach a spell of their own, set "madeFrom" to "spell" and "baseItemId" to a spell of the rules: it is cast as that one, and may only add "damageDice", "healingDice" or "words". "inReturn" is what it asks from who uses it. The server refuses an item that is too strong for the level of the character. The player takes it from their sheet, under "Creaciones": tell them so.',
    args: {
      characterId: id('The character who receives it'),
      name: text('Its name, in the language of the table', MAX_HOMEBREW_NAME),
      madeFrom: {
        type: 'enum',
        values: ['item', 'spell'],
        description: 'Whether "baseItemId" is an item or a spell; an item when omitted',
        required: false,
      },
      baseItemId: id(
        'The item of the rules it is made from, such as "scimitar" or "rope", or the spell, such as "fireball"',
      ),
      attackBonus: integer('Added to its attack and damage rolls', 1, 3, false),
      damageDice: text('Extra damage, such as 1d6', MAX_DAMAGE, false),
      damageType: id('The type of the extra damage; that of the weapon when omitted', false),
      damageAgainst: id('The only type of creature that takes it, such as "dragon"', false),
      armorBonus: integer('Added to the armor class', 1, 3, false),
      healingDice: text('Hit points it gives back, such as 2d4+2', MAX_DAMAGE, false),
      resistance: id('The type of damage it gives resistance to, such as "fire"', false),
      advantageSkill: id('The skill it gives advantage on, such as "stealth"', false),
      advantageSave: {
        type: 'enum',
        values: ABILITIES,
        description: 'The saving throw it gives advantage on',
        required: false,
      },
      words: text('What it does when the rules cannot work it out', MAX_HOMEBREW_TEXT, false),
      inReturn: text('What it asks in return', MAX_HOMEBREW_TEXT, false),
      uses: {
        type: 'enum',
        values: ['always', 'daily', 'charges'],
        description: 'How often it works; always when omitted',
        required: false,
      },
      charges: integer('How many charges, with "uses": "charges"', 1, MAX_HOMEBREW_CHARGES, false),
      whenSpent: {
        type: 'enum',
        values: ['plain', 'gone', 'recharge'],
        description:
          'With no charges left it is a plain item, vanishes, or can be recharged; plain when omitted',
        required: false,
      },
      purpose: text('Why it was made and by whom, as its story tells it', MAX_HOMEBREW_TEXT),
    },
  },
];

const IN_PLAY = new Set([
  'move_token',
  'search',
  'request_roll',
  'reveal',
  'start_combat',
  'go_to_place',
  'apply_damage',
  'heal',
  'set_condition',
  'stabilize',
  'creature_roll',
]);

/** The tools that only make sense in a combat that is running. */
const COMBAT_ONLY = new Set(['attack', 'force_save', 'take_action', 'end_combat']);

/** The tools that are offered only while there is no combat: nobody rests or is given a treasure in the middle of one. */
const OUT_OF_COMBAT = new Set(['rest', 'give_homebrew']);

/** The tools the game master is offered when there is no combat. `start_combat` is one of them, and in a combat it adds creatures to it. */
export const GM_TOOLS_IN_PLAY: readonly GmTool[] = GM_TOOLS.filter(
  (tool) => IN_PLAY.has(tool.name) || OUT_OF_COMBAT.has(tool.name),
);

/**
 * Every tool a call of the game master may name when it is approved, which may be after the table went into a combat:
 * the server still refuses what the table cannot do then.
 */
export const GM_PROPOSABLE_TOOLS: readonly GmTool[] = GM_TOOLS.filter(
  (tool) => IN_PLAY.has(tool.name) || OUT_OF_COMBAT.has(tool.name) || COMBAT_ONLY.has(tool.name),
);

/** What the game master is offered in a combat: the same, and what only a combat has use for. */
export const GM_COMBAT_TOOLS: readonly GmTool[] = GM_TOOLS.filter(
  (tool) => IN_PLAY.has(tool.name) || COMBAT_ONLY.has(tool.name),
);

/** What a companion of the party may do: move itself, look around and roll for itself, nothing of the game master's. */
export const COMPANION_TOOLS: readonly GmTool[] = GM_TOOLS.filter(
  (tool) => tool.name === 'move_token' || tool.name === 'search' || tool.name === 'request_roll',
).map((tool) => {
  const { free: _repositioning, ...args } = tool.args;
  return tool.name === 'move_token' ? { ...tool, description: WALKING, args } : tool;
});

/** What a companion is offered in a combat: its own walk and roll, an attack with a weapon of its sheet and the plain actions. */
export const COMPANION_COMBAT_TOOLS: readonly GmTool[] = [
  ...COMPANION_TOOLS,
  ...GM_TOOLS.filter((tool) => tool.name === 'take_action'),
  ...GM_TOOLS.filter((tool) => tool.name === 'attack').map((tool) => {
    const {
      entry: _entry,
      bonus: _bonus,
      damage: _damage,
      damageType: _type,
      range: _range,
      weaponId,
      ...args
    } = tool.args;
    const { exactlyOne: _groups, ...rest } = tool;
    return {
      ...rest,
      description:
        'Attack with a weapon of your sheet a creature that you see: the server rolls to hit and for damage and spends your action. "weaponId" is the id of the weapon.',
      args: { ...args, weaponId: { ...weaponId, required: true } },
    } as GmTool;
  }),
];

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
