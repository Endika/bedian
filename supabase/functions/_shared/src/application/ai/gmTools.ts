// Generated from src/application/ai/gmTools.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { COMBAT_TOOLS } from './combatTools.ts';
import { PARTY_TOOLS } from './partyTools.ts';
import { SCENE_TOOLS, WALKING } from './sceneTools.ts';
import { TABLE_TOOLS } from './tableTools.ts';
import { DICE, type GmTool, id } from './toolSpec.ts';

/** The tools the game master may use; humans and the AI go through the same ones. */
export const GM_TOOLS: readonly GmTool[] = [
  ...SCENE_TOOLS,
  ...COMBAT_TOOLS,
  ...TABLE_TOOLS,
  ...PARTY_TOOLS,
];

const IN_PLAY = new Set([
  'move_token',
  'search',
  'request_roll',
  'reveal',
  'spawn_token',
  'start_combat',
  'go_to_place',
  'apply_damage',
  'heal',
  'set_condition',
  'stabilize',
  'creature_roll',
  'cast_spell',
  'end_concentration',
  'lasting_effect',
  'recover_magic',
  'use_sorcery_points',
  'take_item',
  'change_coins',
]);

/** The tools that only make sense in a combat that is running. */
const COMBAT_ONLY = new Set(['attack', 'force_save', 'take_action', 'end_combat']);

/** The tools that are offered only while there is no combat: nobody rests or is given a treasure in the middle of one. */
const OUT_OF_COMBAT = new Set(['rest', 'give_homebrew', 'give_item']);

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

/** What the game master is offered in a combat: the same, and what only a combat has use for. `end_turn` is left out of a step that answers nobody. */
export const GM_COMBAT_TOOLS: readonly GmTool[] = GM_TOOLS.filter(
  ({ name }) => IN_PLAY.has(name) || COMBAT_ONLY.has(name) || name === 'end_turn',
);

const CASTING =
  'Cast a spell of level 1 or more, or a cantrip that needs concentration, that your sheet lists as ready: it spends the slot and is refused when none is left. Send in the same reply what it does: "heal" for one that heals and, in a combat, "attack" or "force_save" with its "spellId" for one that strikes or asks for a save, "apply_damage" for one whose dice always hit, or "take_action" with "other" and its economy for any other. Before you cast one at a creature, be near enough and see it: the slot is spent even when it reaches nobody. Any other cantrip needs no call.';
const HEALING =
  'Give back the hit points of the healing spell you cast in this same reply, before this call: "dice" are those of the spell with your modifier, such as "2d8+3", and the server rolls them.';

/** What a companion of the party may do: move itself, look around, roll for itself, cast its own spells and heal with them, nothing of the game master's. */
export const COMPANION_TOOLS: readonly GmTool[] = GM_TOOLS.filter((tool) =>
  ['move_token', 'search', 'request_roll', 'heal', 'cast_spell'].includes(tool.name),
).map((tool) => {
  const {
    free: _repositioning,
    unlock: _unlocking,
    withIds: _group,
    amount: _fixed,
    ...args
  } = tool.args;
  if (tool.name === 'move_token') return { ...tool, description: WALKING, args };
  if (tool.name === 'cast_spell') return { ...tool, description: CASTING };
  if (tool.name === 'heal') {
    return {
      name: tool.name,
      description: HEALING,
      args: { ...args, dice: { ...DICE, required: true } },
    };
  }
  return tool;
});

const SPELL = id('The id of the spell of your sheet: a cantrip, or one you have just cast', false);

const ATTACKING =
  'Attack a creature that you see: the server rolls to hit and for damage and spends your action. Name a weapon of your sheet with "weaponId", or give a spell that strikes with an attack roll: "spellId", its "bonus" (the spell attack of your sheet), its "damage", "damageType" and "range".';
const FORCING =
  'Make creatures that you see roll the saving throw of a spell of yours, named in "spellId": "dc" is the save DC of your sheet and "abilityId" the ability the spell says. The server rolls the damage once and the save of each target, and spends your action. To have the board draw the area, also give "areaShape", "areaX", "areaY" and "areaFeet" (a cone and a line, also "aimX" and "aimY").';
const HURTING =
  'Take from a creature the hit points of a spell of yours, named in "spellId", whose dice always hit, with no attack and no save (magic missile): "dice" are all those that reach that creature, and the server rolls them. Send "take_action" with "other" too, for the action it spends.';

/** What a companion is offered in a combat: its own walk and roll, an attack with a weapon or a spell of its sheet, what its spells do to others and the plain actions. */
export const COMPANION_COMBAT_TOOLS: readonly GmTool[] = [
  ...COMPANION_TOOLS,
  ...GM_TOOLS.filter((tool) => tool.name === 'take_action'),
  ...GM_TOOLS.filter((tool) => tool.name === 'attack').map((tool) => {
    const { entry: _entry, ...args } = tool.args;
    return {
      name: tool.name,
      description: ATTACKING,
      args: { ...args, spellId: SPELL },
      settles: { weaponId: ['range'] },
      exactlyOne: [['weaponId'], ['spellId', 'bonus', 'damage', 'damageType', 'range']],
    };
  }),
  ...GM_TOOLS.filter((tool) => tool.name === 'force_save').map((tool) => {
    const { entry: _entry, ...args } = tool.args;
    return {
      name: tool.name,
      description: FORCING,
      args: { ...args, spellId: { ...SPELL, required: true } },
      exactlyOne: [['abilityId', 'dc']],
    };
  }),
  ...GM_TOOLS.filter((tool) => tool.name === 'apply_damage').map((tool) => {
    const { amount: _fixed, ...args } = tool.args;
    return {
      name: tool.name,
      description: HURTING,
      args: {
        ...args,
        dice: { ...DICE, required: true },
        spellId: { ...SPELL, required: true },
      },
    };
  }),
];
