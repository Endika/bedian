// Generated from src/application/ai/gmTools.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { COMBAT_TOOLS } from './combatTools.ts';
import { PARTY_TOOLS } from './partyTools.ts';
import { SCENE_TOOLS, WALKING } from './sceneTools.ts';
import { TABLE_TOOLS } from './tableTools.ts';
import { DICE, type GmTool, id } from './toolSpec.ts';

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
  'break_wall',
  'touch',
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

const COMBAT_ONLY = new Set(['attack', 'force_save', 'take_action', 'end_combat']);

/** Nobody rests or is given a treasure in the middle of a combat, where features take a turn. */
const OUT_OF_COMBAT = new Set(['rest', 'give_homebrew', 'give_item', 'heal_with_feature']);

export const GM_TOOLS_IN_PLAY: readonly GmTool[] = GM_TOOLS.filter(
  (tool) => IN_PLAY.has(tool.name) || OUT_OF_COMBAT.has(tool.name),
);

/**
 * Approval may come after a combat started: the server still refuses what the table cannot do then.
 */
export const GM_PROPOSABLE_TOOLS: readonly GmTool[] = GM_TOOLS.filter(
  (tool) => IN_PLAY.has(tool.name) || OUT_OF_COMBAT.has(tool.name) || COMBAT_ONLY.has(tool.name),
);

/** `end_turn` is left out of a step that answers nobody. */
export const GM_COMBAT_TOOLS: readonly GmTool[] = GM_TOOLS.filter(
  ({ name }) => IN_PLAY.has(name) || COMBAT_ONLY.has(name) || name === 'end_turn',
);

const CASTING =
  'Cast a spell that your sheet lists as ready. One listed as "whole" is cast by this call alone, cantrips too, in a combat and, if it heals, out of it as well: say only whom it is aimed at, with "targetIds" (the same id twice for two of its rays or darts), or the cell where its area falls or towards which it runs, with "x" and "y"; with neither, an area falls where it catches the most foes and the fewest friends. The server does all the rest and spends the slot and the action; if it is refused nothing was spent. Any other spell of level 1 or more, or a cantrip that needs concentration, only spends the slot here and is refused when none is left: send in the same reply what it does: "heal" for one that heals and, in a combat, "attack" or "force_save" with its "spellId" for one that strikes or asks for a save, "apply_damage" for one whose dice always hit, or "take_action" with "other" and its economy for any other. Before you cast one of those at a creature, be near enough and see it: the slot is spent even when it reaches nobody. Any other cantrip that is not whole needs no call.';
const HEALING =
  'Give back the hit points of a healing spell that is not cast whole, which you cast in this same reply, before this call: "dice" are those of the spell with your modifier, such as "2d8+3", and the server rolls them.';

export const COMPANION_TOOLS: readonly GmTool[] = GM_TOOLS.filter((tool) =>
  ['move_token', 'search', 'request_roll', 'heal', 'cast_spell'].includes(tool.name),
).map((tool) => {
  const {
    free: _repositioning,
    unlock: _unlocking,
    said: _quoting,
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

const SPELL = id(
  'The id of a spell of your sheet that is not whole: a cantrip, or one you have just cast',
  false,
);

const ATTACKING =
  'Attack a creature that you see: the server rolls to hit and for damage and spends your action. Name a weapon of your sheet with "weaponId", or give a spell that is not listed as whole and strikes with an attack roll: "spellId", its "bonus" (the spell attack of your sheet), its "damage", "damageType" and "range".';
const FORCING =
  'Make creatures that you see roll the saving throw of a spell of yours that is not listed as whole, named in "spellId": "dc" is the save DC of your sheet and "abilityId" the ability the spell says. The server rolls the damage once and the save of each target, and spends your action. To have the board draw the area, also give "areaShape", "areaX", "areaY" and "areaFeet" (a cone and a line, also "aimX" and "aimY").';
const HURTING =
  'Take from a creature the hit points of a spell of yours that is not listed as whole, named in "spellId", whose dice always hit, with no attack and no save: "dice" are all those that reach that creature, and the server rolls them. Send "take_action" with "other" too, for the action it spends.';

/** Attacks only with a weapon or a spell of its sheet. */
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
