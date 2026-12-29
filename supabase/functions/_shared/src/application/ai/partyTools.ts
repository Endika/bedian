// Generated from src/application/ai/partyTools.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { AREA_SHAPES, MAX_AREA_FEET } from '../../domain/board/areaCells.ts';
import { HEALING_FEATURES } from '../../domain/character/ClassFeatures.ts';
import { MAX_DAY, MAX_JOURNEY_DAYS } from '../../domain/mechanics/RestPolicy.ts';
import { MAX_KEEPSAKE_NAME } from '../character/sheet/edits.ts';
import {
  MAX_HOMEBREW_CHARGES,
  MAX_HOMEBREW_NAME,
  MAX_HOMEBREW_TEXT,
} from '../character/sheet/homebrewDraft.ts';
import {
  ABILITIES,
  coordinate,
  DAMAGE_TYPES,
  flag,
  type GmTool,
  id,
  ids,
  integer,
  MAX_AMOUNT,
  MAX_DICE_TEXT,
  MAX_QUANTITY,
  oneOf,
  text,
} from './toolSpec.ts';

const MAX_SPELL_TARGETS = 20;
const MAX_EFFECT_NAME = 80;
const MAX_REACHED = 20;

const CARRIED = {
  itemId: id('The item of the rules, such as "rope"', false),
  name: text('The thing of the story, in the language of the table', MAX_KEEPSAKE_NAME, false),
  quantity: integer('How many; one when omitted', 1, MAX_QUANTITY, false),
};
const ONE_THING = [['itemId'], ['name']];

export const PARTY_TOOLS: readonly GmTool[] = [
  {
    name: 'rest',
    description:
      'Let the party rest, only when the players ask for it or agree to it and the place is safe. "long" is a night of sleep: it ends the day of the game, and everyone who rests recovers all their hit points and hit dice and loses a level of exhaustion. "short" is about an hour: it does not change the day, and then each character may spend hit dice, one at a time, which the server rolls. "sleepless" is a night with no sleep: it ends the day and gives nothing, and when the table asks for it every character that takes part rolls a Constitution saving throw, which the server rolls, and a failed one adds a level of exhaustion (you cannot turn that option on). For a journey of several days send "days" with "long" or "sleepless": the days go by one after another in one call, each with its night, and the journey stops before a night in which somebody could die of exhaustion (hunger, thirst or lack of sleep), so read in the result the day it reached. Send "interrupted": true when something stops the rest before it is over: a short rest then gives nothing and a long one only counts as a short one. The server decides who can rest and rolls every die: the day and the days of a journey are the only numbers you send. It is refused while a combat runs, while somebody is dying, when the day you send is over, and when somebody could die of exhaustion in the first night, which only the person who runs the table may decide.',
    args: {
      kind: oneOf(['short', 'long', 'sleepless'], 'The kind of rest', true),
      day: integer('The day of the game, as the scene shows it', 1, MAX_DAY),
      days: integer(
        'For a journey, how many days go by; one when omitted. Not for a short or interrupted rest',
        1,
        MAX_JOURNEY_DAYS,
        false,
      ),
      interrupted: flag('True if something stops the rest before it is over; false when omitted'),
    },
  },
  {
    name: 'cast_spell',
    description:
      'Have a character of the party cast a spell that its sheet lists as ready. One listed as "whole" is cast by this call alone, cantrips too, in a combat and, if it heals, out of it as well: say only whom it is aimed at, with "targetIds" (the same id twice for two of its rays or darts), or the cell where its area falls or towards which it runs, with "x" and "y"; with neither, an area falls where it catches the most foes and the fewest friends. The server checks the range and the walls, works out who is caught, friends too, rolls everything, applies it and spends the slot and the action: send no attack, force_save, apply_damage, heal or take_action for it. Cast only the spell the player asks for: when it is not ready or no slot is left for it, say so and let them choose, and never cast another in its place. If it is refused nothing was spent. One that lasts and harms turn after turn answers "lasts": the server goes on rolling it until the concentration ends, so send no lasting_effect unless its caster moves the area. One that answers "again" may be done again in each later turn while its concentration holds, for no slot and with the action or the bonus action it says: another blow, another bolt, or its area moved elsewhere. A flaming-sphere harms nobody as it appears, beside whom it is aimed at: moved with that same call onto a creature, it burns it. That is this same call, with no level. One listed with "its damage in later turns too" goes on burning whom it hurt with no concentration: the server rolls that as their turns go by, so never send it. One listed as "a reaction" is the only one cast out of its turn: call it as soon as its caster is hurt, aimed at who did it. Of what its text says beyond hit points (a push, a condition, a light) the server does nothing: that is yours. Any other spell of level 1 or more, or a cantrip that needs concentration (guidance, resistance, dancing-lights), only spends the slot here, or none for a spell that its sheet casts without a slot, unless you ask for a higher level: send together, in one reply, the calls that resolve it: attack or force_save, or its dice to apply_damage or heal when nothing is rolled for it, or take_action with "other" and its economy when it is none of those. A whole one that marks or curses a creature (hunters-mark, hex) adds its dice to every hit of its caster on it by itself: never send them. One that is not whole and adds damage to every hit goes on doing it in later turns: after each hit, apply_damage with its dice. One that needs concentration stays on the sheet of its caster until it ends, and another of them ends the one before; the server makes the saves to keep it when its caster is hurt. Call it before you tell what the spell does. Any other cantrip that is not whole and a spell cast as a ritual need no call.',
    args: {
      characterId: id('The character who casts it'),
      spellId: id('The id of the spell, as its sheet lists it'),
      level: integer(
        'The level of the slot, to cast it stronger; the lowest that serves when omitted',
        1,
        9,
        false,
      ),
      metamagic: id(
        'For a sorcerer: the metamagic of its sheet that a whole spell is cast with; the server takes its points and applies it',
        false,
      ),
      damageType: oneOf(
        DAMAGE_TYPES,
        'Only for a whole spell that lists several kinds of damage to choose from: the one its caster chooses',
      ),
      targetIds: ids(
        'The tokens a whole spell is aimed at; one for an area',
        MAX_SPELL_TARGETS,
        false,
      ),
      x: coordinate('column of the cell where an area falls or towards which it runs', false),
      y: coordinate('row of that same cell', false),
      sparesFriends: flag(
        'True when whoever casts it wants nobody of the group hurt ("sin quemar a Drako"): if the area cannot help catching one of them it is refused, and nothing is spent. When they step aside first for that, send this call before any move: refused, it says from which cells it can be cast. Omitted when they say nothing of it: then it catches friends too, as the rules say',
      ),
    },
  },
  {
    name: 'end_concentration',
    description:
      'Have a character of the party let go of the spell its sheet says it is concentrating on: because its player wants to, because its duration is over or because what it was for is done. Damage that breaks it, a fall and another spell of concentration end it by themselves, with no call.',
    args: { characterId: id('The character who lets go of it') },
  },
  {
    name: 'lasting_effect',
    description:
      'Write down what a spell of concentration does again and again to whoever begins or ends a turn within its reach (a wall of fire, spirit guardians, a moonbeam, the vines that crush somebody). A cast_spell that answers "lasts" has written it already. For any other, call it once, right after the cast_spell or the "concentrating" condition of its caster and the calls that resolve what the spell does as it appears: from then on the server rolls the save and the damage of each turn and applies them, until the concentration ends. Call it again, whole, when the caster moves the area. It is not for what a spell adds to the hits of its caster, nor for what the caster does again with its own action. Say whom it reaches in one way only: "targetIds", or "aroundFeet" from its caster, or an area, with "beyondFeet" for one that also reaches whoever is that near to it.',
    args: {
      tokenId: id('The creature that keeps up the spell'),
      name: text('The name of the spell, in the language of the table', MAX_EFFECT_NAME),
      when: oneOf(
        ['start', 'end'],
        'Whether its rules make it act as a turn begins or as it ends. In the rules of this table, whatever you remember of others, nearly every area acts as it ends (spirit-guardians, moonbeam, wall-of-fire, cloudkill); web, sleet-storm, stinking-cloud, conjure-elemental and ensnaring-strike act as it begins',
        true,
      ),
      abilityId: oneOf(ABILITIES, 'The ability of the save; leave it out when there is no save'),
      dc: integer('The difficulty class of the save', 0, 100, false),
      damage: text('The damage dice, such as 5d8, at the level it was cast', MAX_DICE_TEXT, false),
      damageType: oneOf(DAMAGE_TYPES, 'The damage type'),
      halfOnSuccess: flag('True if a success takes half of the damage'),
      conditionId: id('The id of the condition a failure gives, such as "restrained"', false),
      targetIds: ids('The creatures it holds, wherever they go', MAX_REACHED, false),
      aroundFeet: integer('The feet it reaches around its caster', 1, MAX_AREA_FEET, false),
      areaShape: oneOf(AREA_SHAPES, 'The shape of the area; a wall is a line'),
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
      beyondFeet: integer('How far beyond the area it reaches', 0, MAX_AREA_FEET, false),
      spareIds: ids(
        'Whom it never touches: those its caster chose, or those on the safe side of a wall',
        MAX_REACHED,
        false,
      ),
    },
    exactlyOne: [['targetIds'], ['aroundFeet'], ['areaShape', 'areaX', 'areaY', 'areaFeet']],
  },
  {
    name: 'heal_with_feature',
    description:
      'With no combat on, have a character mend with a feature that its sheet lists under "Heals with no spell": "lay-on-hands" gives back hit points from its pool, all that are lacking or the amount you give; "cure-poison" ends the poisoned condition; "second-wind" rolls and heals only itself. The server applies it all and spends the feature: send no heal nor set_condition for it. Move it next to whom it touches first.',
    args: {
      tokenId: id('The token of the character who has the feature'),
      action: oneOf(HEALING_FEATURES, 'The feature', true),
      targetId: id('Whom it touches; itself when omitted', false),
      amount: integer('The hit points "lay-on-hands" gives', 1, 100, false),
    },
  },
  {
    name: 'recover_magic',
    description:
      'Have a wizard use Arcane Recovery or a sorcerer Sorcerous Restoration when a short rest is over, or a warlock Magical Cunning with a rite of a minute: its sheet says when it can. The server gives back the slots or the points.',
    args: { characterId: id('The character who recovers it') },
  },
  {
    name: 'use_sorcery_points',
    description:
      'Have a sorcerer spend sorcery points on a metamagic that its sheet lists, right after the cast_spell it changes, unless that call named it and answered "cast", or turn points into a slot it has spent ("makeSlot") or a slot into points ("burnSlot"). What the metamagic changes of the spell is yours to apply.',
    args: {
      characterId: id('The sorcerer'),
      metamagic: id('The id of the metamagic, as its sheet lists it', false),
      makeSlot: integer('The level of the slot it makes', 1, 5, false),
      burnSlot: integer('The level of the slot it turns into points', 1, 9, false),
    },
    exactlyOne: [['metamagic'], ['makeSlot'], ['burnSlot']],
  },
  {
    name: 'give_item',
    description:
      'Put something in the bag of a character, in the same turn you tell that they get it: what they find, are given, buy or make. Send "itemId" for an item of the rules, or "name" for a thing of the story, such as a key, a letter or a watch. It is a plain thing with no powers: for a special one use give_homebrew. When it is bought, call change_coins once you have read the answer, which tells what the rules ask for all of it: charge that, unless you tell why it is cheaper or dearer.',
    args: {
      characterId: id('The character who receives it'),
      ...CARRIED,
    },
    exactlyOne: ONE_THING,
  },
  {
    name: 'take_item',
    description:
      'Take something out of the bag of a character, in the same turn you tell that they hand it over, use it up, sell it or lose it. Send "itemId" or "name" as its sheet lists it. Coins go with change_coins, never here.',
    args: {
      characterId: id('The character who no longer has it'),
      ...CARRIED,
    },
    exactlyOne: ONE_THING,
  },
  {
    name: 'change_coins',
    description:
      'Give coins to a character, or have it pay with a negative amount, in the same turn you tell it. The server breaks a larger coin when it has no change, and refuses a payment it cannot afford.',
    args: {
      characterId: id('The character whose coins change'),
      amount: integer('Coins to add, or to pay when negative', -MAX_AMOUNT, MAX_AMOUNT),
      currency: id('The coin, as the sheet names it, such as "gp"'),
    },
  },
  {
    name: 'give_homebrew',
    description:
      'Make a special item for one character of the party and give it to them: a treasure, a reward, or what somebody forges or enchants for them in the story. Only when the story has earned it, never just because a player asks for power, and one item at a time. It is made from a plain item of the rules ("baseItemId") and does at least one of: "attackBonus" or "damageDice" (only on a weapon), "armorBonus", "healingDice", "resistance", "advantageSkill", "advantageSave" or "words". Prefer an effect the rules can work out; "words" is for what they cannot, and then it says what happens, small and clear, with no bonus, damage or healing in it. To teach a spell of their own, set "madeFrom" to "spell" and "baseItemId" to a spell of the rules: it is cast as that one, and may only add "damageDice", "healingDice" or "words". "inReturn" is what it asks from who uses it. The server refuses an item that is too strong for the level of the character. The player takes it from their sheet, under "Creaciones": tell them so.',
    args: {
      characterId: id('The character who receives it'),
      name: text('Its name, in the language of the table', MAX_HOMEBREW_NAME),
      madeFrom: oneOf(
        ['item', 'spell'],
        'Whether "baseItemId" is an item or a spell; an item when omitted',
      ),
      baseItemId: id(
        'The item of the rules it is made from, such as "scimitar" or "rope", or the spell, such as "fireball"',
      ),
      attackBonus: integer('Added to its attack and damage rolls', 1, 3, false),
      damageDice: text('Extra damage, such as 1d6', MAX_DICE_TEXT, false),
      damageType: id('The type of the extra damage; that of the weapon when omitted', false),
      damageAgainst: id('The only type of creature that takes it, such as "dragon"', false),
      armorBonus: integer('Added to the armor class', 1, 3, false),
      healingDice: text('Hit points it gives back, such as 2d4+2', MAX_DICE_TEXT, false),
      resistance: id('The type of damage it gives resistance to, such as "fire"', false),
      advantageSkill: id('The skill it gives advantage on, such as "stealth"', false),
      advantageSave: oneOf(ABILITIES, 'The saving throw it gives advantage on'),
      words: text('What it does when the rules cannot work it out', MAX_HOMEBREW_TEXT, false),
      inReturn: text('What it asks in return', MAX_HOMEBREW_TEXT, false),
      uses: oneOf(['always', 'daily', 'charges'], 'How often it works; always when omitted'),
      charges: integer('How many charges, with "uses": "charges"', 1, MAX_HOMEBREW_CHARGES, false),
      whenSpent: oneOf(
        ['plain', 'gone', 'recharge'],
        'With no charges left it is a plain item, vanishes, or can be recharged; plain when omitted',
      ),
      purpose: text('Why it was made and by whom, as its story tells it', MAX_HOMEBREW_TEXT),
    },
  },
];
