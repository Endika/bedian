// Generated from src/application/ai/sceneTools.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { MAX_LABEL_LENGTH } from '../../domain/board/GridMap.ts';
import {
  coordinate,
  DAMAGE_TYPES,
  DICE,
  flag,
  type GmTool,
  id,
  ids,
  integer,
  MAX_AMOUNT,
  MAX_LIST_ITEMS,
  MAX_TEXT_LENGTH,
  oneOf,
  text,
} from './toolSpec.ts';

const MAX_ROLL_REASON = 80;
const VISIBILITY = oneOf(['public', 'gm', 'self'], 'Who sees the result; defaults to public');

export const WALKING =
  'Move a token, to a cell with "x" and "y" or beside another token or an object of the scene with "near" (send one of the two). The server finds the nearest free cell beside "near" and the way there. It opens the closed doors on its way; a locked one stops it. The move follows the movement rules and is refused if it is not allowed. In a combat a token whose movement does not reach walks as far as it gets, and the answer says where it stopped. Walking, in a combat, out of the reach of a hostile creature that can still react provokes its opportunity attack unless the token has disengaged: the attack is made on the way, and a token that drops stops where it was hit.';
const REPOSITIONING =
  ' With no combat on, a token walks as far as the story takes it, in one call. Send "free": true, with "x" and "y", only to reposition a token that stands where it should not (for example in rock after a change of map): it is put on that cell with no walk, no cost and no walls in the way, as long as the cell is free ground a creature can stand on. It is for repositioning, never for normal movement.';

export const SCENE_TOOLS: readonly GmTool[] = [
  {
    name: 'move_token',
    description: `${WALKING}${REPOSITIONING}`,
    args: {
      tokenId: id('The token to move'),
      x: coordinate('column', false),
      y: coordinate('row', false),
      near: id('The token or the object to stand beside, instead of "x" and "y"', false),
      withIds: ids(
        'The other tokens that walk along, each to a free cell beside the first: send one call for a group that goes together, never one for each. Not in a combat',
        MAX_LIST_ITEMS,
        false,
      ),
      free: flag(
        'True to reposition the token on "x" and "y" ignoring walls and distance; needs "x" and "y"',
      ),
      said: text(
        'In a combat, for the character of a player: the words of that player that say they move ("me acerco", "doy un paso atrás"), copied as they wrote them. Words that only strike, cast or aim at somebody ("le ataco cuerpo a cuerpo") say no walk. With none, ask before you move it',
        MAX_TEXT_LENGTH,
        false,
      ),
      unlock: flag(
        'True to go through a locked door on the way, only once the players have opened it with a key, a check or by force',
      ),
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
      'Ask a character to roll dice, for example a check or a saving throw, and wait for the result. For a check or a saving throw send "check" and the server adds the bonus of the sheet.',
    args: {
      characterId: id('The character who rolls'),
      dice: DICE,
      check: text(
        'What a check or a saving throw is of: the id of a skill ("athletics"), of an ability with no skill ("str"), "save-" and an ability ("save-dex"), or "death" for a saving throw against death, but not in a combat, where the server rolls it as the turn of whoever is dying comes. The server adds the bonus of the sheet to "dice", which is then "1d20", or "2d20kh1" with advantage and "2d20kl1" with disadvantage',
        MAX_LABEL_LENGTH,
        false,
      ),
      reason: text('What the roll is for, for example "Stealth check"', MAX_TEXT_LENGTH),
      visibility: VISIBILITY,
    },
  },
  {
    name: 'apply_damage',
    description:
      'Subtract hit points from a token, for damage that no attack or saving throw of a combat deals (a trap, a fall, fire), with the "dice" the server rolls, or the "amount" when it is fixed (send one of the two): resistances are not applied. Never roll or make up an amount yourself. A character that drops to 0 is dying and a creature that does is down.',
    args: {
      tokenId: id('The token that is hurt'),
      dice: { ...DICE, required: false },
      amount: integer('Hit points lost, when they are fixed', 1, MAX_AMOUNT, false),
      damageType: oneOf(DAMAGE_TYPES, 'The damage type'),
    },
    exactlyOne: [['dice'], ['amount']],
  },
  {
    name: 'heal',
    description:
      'Give hit points back to a token, never beyond its maximum, with the "dice" the server rolls, modifiers included ("2d8+3" for a spell or a potion), or the "amount" when it is fixed (send one of the two). Never roll or make up an amount yourself. A creature at 0 hit points is on its feet again.',
    args: {
      tokenId: id('The token that is healed'),
      dice: { ...DICE, required: false },
      amount: integer('Hit points back, when they are fixed', 1, MAX_AMOUNT, false),
    },
    exactlyOne: [['dice'], ['amount']],
  },
  {
    name: 'break_wall',
    description:
      'Make a hole in the map: what stands between two cells (a wall, a window, a door, locked or blocked, or solid rock, which is left as rubble) is gone for good, and everybody may walk, see and shoot through it. Call it once something in the story breaks through (an explosion the players aim at the wall, a ram, a giant, hours with a pickaxe) and you allow it. A spell that harms creatures breaks no wall by itself.',
    args: {
      x: coordinate('column of a cell at one side of the wall'),
      y: coordinate('row of that cell'),
      toX: coordinate(
        'column of the cell straight across, at the other side, 6 cells away at most',
      ),
      toY: coordinate('row of that other cell'),
      wide: flag('True for a hole three cells wide, as a great explosion leaves; one when omitted'),
    },
  },
  {
    name: 'touch',
    description:
      'A character opens, lifts, pulls or touches something of the map that might hide a trap: a chest, a lever, an altar, a door. Call it before you tell what comes of it, with the cell of the thing, which must be next to the character: move it there first. A closed door opens with it, and whoever opens it stays on this side; to go through one, move_token to the other side is enough. You are never told of a trap that nobody has found, so call it for any such thing and say nothing of the check itself: the server knows whether one goes off, and rolls and writes all that it does.',
    args: {
      tokenId: id('The token of who touches it'),
      x: coordinate('column of a cell of the thing'),
      y: coordinate('row of that cell'),
    },
  },
  {
    name: 'set_condition',
    description:
      'Put a condition on a token, or take it off, for example "poisoned" or "prone". When a foe surrenders, put "surrendered" on it: it stops fighting, the combat ends when no other foe stands, and the group gets its experience as if it had been beaten. Never leave a surrender only in the narration. When a creature that is not a character of the party casts a spell of concentration, put "concentrating" on it, and take it off when it lets go of the spell: the server makes its saves when it is hurt and takes it off if one fails. A character of the party gets it with cast_spell, with no call.',
    args: {
      tokenId: id('The token'),
      conditionId: id('The id of the condition, such as "poisoned"'),
      on: flag('True to put it on, false to take it off', true),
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
      dice: DICE,
      reason: text('What the roll is for, for example "Stealth check"', MAX_ROLL_REASON),
      visibility: oneOf(['public', 'gm'], 'Who sees the result; defaults to public'),
    },
  },
];
