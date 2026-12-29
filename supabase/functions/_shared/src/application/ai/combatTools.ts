// Generated from src/application/ai/combatTools.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { AREA_SHAPES, MAX_AREA_FEET } from '../../domain/board/areaCells.ts';
import { CLASS_FEATURES } from '../../domain/character/ClassFeatures.ts';
import {
  ABILITIES,
  coordinate,
  DAMAGE_TYPES,
  flag,
  type GmTool,
  id,
  ids,
  integer,
  MAX_DICE_TEXT,
  oneOf,
  text,
} from './toolSpec.ts';

const MAX_ENTRY = 80;
const MAX_TARGETS = 20;
const ECONOMY = oneOf(['action', 'bonus', 'reaction'], 'What it spends; the action when omitted');

export const COMBAT_TOOLS: readonly GmTool[] = [
  {
    name: 'attack',
    description:
      'Make an attack with a creature of the turn against another token: the server rolls to hit and for damage, applies the result and spends the action of the turn; the Sneak Attack of a rogue is added by itself when it is due. "attacksLeft" in the answer is how many more it may still make in this turn with that same action, also after walking; with none in the answer it has no more. Name the attack with "entry" (an action of its stat block) or "weaponId", or give "bonus", "damage", "damageType" and "range" for one that is in no list (a trick, a spell that is not listed as whole).',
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
      damage: text('The damage dice, such as 2d6+3, or a number', MAX_DICE_TEXT, false),
      damageType: oneOf(DAMAGE_TYPES, 'The damage type'),
      range: oneOf(['melee', 'ranged'], 'Whether it reaches 5 feet or as far as the map'),
      economy: ECONOMY,
    },
    settles: { weaponId: ['entry', 'range'], entry: ['range'] },
    exactlyOne: [['entry'], ['weaponId'], ['bonus', 'damage', 'damageType', 'range']],
  },
  {
    name: 'force_save',
    description:
      'Make creatures roll a saving throw against an effect of a creature of the turn: the damage is rolled once, each target rolls its own save, and a failure takes all of it (or the condition). Name the effect with "entry" (an action of its stat block), or give "abilityId" and "dc", and optionally "damage" with "damageType", "halfOnSuccess" and "conditionId". The targets are the ones in "targetIds", except whoever a wall or a closed door shelters from where the effect starts, who takes nothing. For an effect of an area always give "areaShape", "areaX", "areaY" and "areaFeet" (a cone and a line, also "aimX" and "aimY", the cell they run towards): the board draws it, and it starts there.',
    args: {
      tokenId: id('The creature that causes the effect, which must be of the turn'),
      targetIds: ids('Who rolls', MAX_TARGETS),
      entry: text('The name of the action of its stat block, as it is listed', MAX_ENTRY, false),
      abilityId: oneOf(ABILITIES, 'The ability of the save'),
      dc: integer('The difficulty class', 0, 100, false),
      damage: text('The damage dice on a failure, such as 8d6, or a number', MAX_DICE_TEXT, false),
      damageType: oneOf(DAMAGE_TYPES, 'The damage type'),
      halfOnSuccess: flag('True if a success takes half of the damage'),
      conditionId: id(
        'The id of the condition a failure gives, such as "restrained"; leave it out when the effect gives none of those the rules list, as a change of shape does',
        false,
      ),
      areaShape: oneOf(
        AREA_SHAPES,
        'The shape of the area, which a sphere and a cube are centred on its cell',
      ),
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
      'A creature of the turn takes an action that is not an attack: "dash" (more movement), "disengage" (in Spanish, "destrabarse"), "dodge", "stand" to get up from prone, "grapple" to hold the creature of targetId and "knock-down" to shove it to the ground, "push" to shove it 5 feet away, or "other" for anything else that takes the action (binding a wound, using an object, helping, a check that is the whole turn): call it together with the roll, which spends nothing by itself. For "grapple", "knock-down" and "push", of a character with its bare hands on somebody within 5 feet, that call is enough: the server makes the other creature save, spends one attack, puts the condition on it or moves its token, and answers with "works", and for a push with "moved", false when something behind it stopped it, and "fellFeet" when it went down a chasm; roll nothing for it. Whoever is held stays so until an action of its own breaks it free or whoever holds it lets go: take "grappled" off it then with set_condition. If whoever holds it walks away, the server frees it as its turn begins. A character also has the features of its class and its species that its turn lists after "class": "second-wind" rolls and heals, "action-surge" gives the action back once it is spent, "rage" gives its resistances and its damage by itself, and "patient-defense", "step-of-the-wind", "bonus-dash" and "bonus-disengage" do what they say with the bonus action; "reckless-attack", before its first attack and spending nothing, gives its Strength attacks advantage, and whoever attacks it too, until its next turn; "lay-on-hands" heals with the bonus action the creature of targetId, itself or one within 5 feet, from the pool of hit points its turn lists, all it lacks or the amount you give, and "cure-poison" ends its poisoned condition for 5 of them; "bonus-strike" and "flurry-of-blows" strike the creature of targetId with the bonus action, roll and apply it, and after a flurry "flurry-strike" makes each strike that is left, on the same creature or another; "innate-sorcery" gives, until the combat ends, advantage and 1 more of save DC to the spells of a sorcerer listed as whole, and to any other you give them; "bardic-inspiration", "channel-divinity" and "wild-shape" only count the use, and what they do is yours to apply: for a Divine Spark, send the dice its turn lists, exactly as they are, to "heal", or to "force_save" with "con" and "halfOnSuccess". "breath-cone" (15 feet) and "breath-line" (30 feet) breathe towards the creature of targetId in place of one attack, over everybody on the way, friends too, and roll the saves and the damage; "fires-burn", "frosts-chill" and "hills-tumble" are there after a hit of the turn and add to it their damage, or knock the creature prone; the 10 feet of speed that "frosts-chill" takes are yours; "adrenaline-rush" dashes and gives its temporary hit points; "clouds-jaunt", "draconic-flight", "large-form" and "stonecunning" only count the use, and what they do is yours to apply.',
    args: {
      tokenId: id('The creature, which must be of the turn'),
      action: oneOf(
        [
          'dash',
          'disengage',
          'dodge',
          'stand',
          'grapple',
          'knock-down',
          'push',
          'other',
          ...CLASS_FEATURES,
        ],
        'What it does',
        true,
      ),
      economy: oneOf(['action', 'bonus'], 'What it spends; the action when omitted'),
      targetId: id(
        'Whom the feature strikes, breathes at or touches, or who is grappled, knocked down or pushed; "lay-on-hands" and "cure-poison" touch itself when omitted',
        false,
      ),
      amount: integer('The hit points "lay-on-hands" gives', 1, 100, false),
    },
  },
  {
    name: 'end_turn',
    description:
      'End the turn of a player character of the turn, only when its player has said that the turn is over ("termino mi turno", "paso"). Telling what the character does is not saying so: an attack, a bonus action or movement may be left, so do not call it then, and ask that player what else the character does. The turn passes once you have narrated, so end with what happened, with no question and without naming who goes next.',
    args: { tokenId: id('The character, which must be of the turn') },
  },
];
