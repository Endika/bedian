import type { Character, ClassLevels, FeatChoices } from '../../../src/domain/character/Character';
import { deriveStats } from '../../../src/domain/character/deriveStats';
import { masteryOffer } from '../../../src/domain/mechanics/srd/weaponMasteries';
import type { RuleProfile } from '../../../src/domain/rules/RuleProfile';
import { abilityScores, classLevels, feat, makeCharacter, srdProfile } from './characterFixtures';
import { spellsOf } from './spells';

const profile = await srdProfile();

/** The first weapons of each class that its level lets it master, as many as it may. */
export function masteredBy(classes: readonly ClassLevels[]): Character['weaponMasteryIds'] {
  return Object.fromEntries(
    classes.map(({ classId, level }) => {
      const { count, weaponIds } = masteryOffer(
        profile,
        profile.classes.find(({ id }) => id === classId) as never,
        level,
      );
      return [classId, weaponIds.slice(0, count)];
    }),
  );
}

/** The coins the alternatives of the starting equipment give, by currency. */
export function startingCoins({ classes, backgroundId, creation }: Character): Character['coins'] {
  const { classPackageId, backgroundPackageId } = creation.startingEquipment;
  const packages = [
    profile.classes
      .find(({ id }) => id === classes[0]?.classId)
      ?.startingEquipment.find(({ id }) => id === classPackageId),
    profile.backgrounds
      .find(({ id }) => id === backgroundId)
      ?.equipment.find(({ id }) => id === backgroundPackageId),
  ];
  const coins: Record<string, number> = {};
  for (const money of packages.flatMap((found) => (found?.money ? [found.money] : []))) {
    coins[money.currencyId] = (coins[money.currencyId] ?? 0) + money.amount;
  }
  return coins;
}

/** The character with the masteries its classes ask for and the coins of its alternatives, unless the overrides gave their own. */
function withMasteries(character: Character, overrides: Partial<Character>): Character {
  return {
    ...character,
    weaponMasteryIds:
      overrides.weaponMasteryIds === undefined
        ? masteredBy(character.classes)
        : character.weaponMasteryIds,
    coins: overrides.coins === undefined ? startingCoins(character) : character.coins,
  };
}

export const wizardInitiate: FeatChoices = {
  kind: 'spells',
  listClassId: 'wizard',
  abilityId: 'int',
  cantripIds: ['acid-splash', 'prestidigitation'],
  spellIds: ['shield'],
};

export const clericInitiate: FeatChoices = {
  kind: 'spells',
  listClassId: 'cleric',
  abilityId: 'wis',
  cantripIds: ['spare-the-dying', 'thaumaturgy'],
  spellIds: ['cure-wounds'],
};

const stack = (itemId: string, quantity = 1) => ({ itemId, quantity, equipped: false });

/** The character with the hit points it has when made: the maximum, and no temporary ones. */
export function withFullHitPoints(character: Character, profile: RuleProfile): Character {
  return {
    ...character,
    hitPoints: { current: deriveStats(character, profile).maxHitPoints, temporary: 0 },
  };
}

/**
 * A human soldier fighter made with the standard array: 15 Strength, 14 Dexterity, 13 Constitution,
 * 12 Charisma, 10 Wisdom and 8 Intelligence, +2 Strength and +1 Constitution from the background,
 * so 17, 14, 14, 8, 10 and 12, and 12 hit points.
 */
export function fighterCharacter(overrides: Partial<Character> = {}): Character {
  return withMasteries(
    makeCharacter({
      speciesChoices: { skillful: 'stealth', versatile: 'alert' },
      originFeats: { background: null, species: null },
      classes: [classLevels('fighter', 1)],
      baseAbilityScores: abilityScores(15, 14, 13, 8, 10, 12),
      backgroundAbilityIncreases: { str: 2, con: 1 },
      feats: [feat('archery', { source: { kind: 'class', classId: 'fighter', level: 1 } })],
      proficiencies: {
        skillIds: ['insight', 'survival'],
        expertiseSkillIds: [],
        toolIds: [],
        backgroundToolId: 'dice',
        languageIds: ['elvish', 'dwarvish'],
        weaponIds: [],
      },
      equipment: [
        stack('chain-mail'),
        stack('greatsword'),
        stack('flail'),
        stack('javelin', 8),
        stack('dungeoneer-pack'),
        stack('spear'),
        stack('shortbow'),
        stack('arrows', 20),
        stack('dice'),
        stack('healers-kit'),
        stack('quiver'),
        stack('clothes-travelers'),
      ],
      hitPoints: { current: 12, temporary: 0 },
      ...overrides,
    }),
    overrides,
  );
}

/** A human sage wizard: 8, 12, 13, 15, 14 and 10, +2 Intelligence and +1 Constitution, so Intelligence 17. */
export function wizardCharacter(overrides: Partial<Character> = {}): Character {
  return withMasteries(
    makeCharacter({
      backgroundId: 'sage',
      speciesChoices: { skillful: 'stealth', versatile: 'alert' },
      originFeats: { background: wizardInitiate, species: null },
      classes: [classLevels('wizard', 1)],
      baseAbilityScores: abilityScores(8, 12, 13, 15, 14, 10),
      backgroundAbilityIncreases: { int: 2, con: 1 },
      feats: [],
      proficiencies: {
        skillIds: ['insight', 'medicine'],
        expertiseSkillIds: [],
        toolIds: [],
        backgroundToolId: null,
        languageIds: ['elvish', 'dwarvish'],
        weaponIds: [],
      },
      equipment: [
        stack('dagger', 2),
        stack('quarterstaff', 2),
        stack('robe', 2),
        stack('spellbook'),
        stack('scholars-pack'),
        stack('calligraphers-supplies'),
        stack('book'),
        stack('parchment', 8),
      ],
      spells: spellsOf({
        wizard: {
          cantripIds: ['fire-bolt', 'light', 'mage-hand'],
          preparedIds: ['magic-missile', 'shield', 'sleep', 'detect-magic'],
          spellbookIds: [
            'magic-missile',
            'shield',
            'sleep',
            'detect-magic',
            'burning-hands',
            'charm-person',
          ],
        },
      }),
      hitPoints: { current: 8, temporary: 0 },
      ...overrides,
    }),
    overrides,
  );
}

/** A human acolyte cleric of the protector order: 8 Dexterity, 14, 13, 10, 15 and 12, +2 Wisdom and +1 Intelligence. */
export function clericCharacter(overrides: Partial<Character> = {}): Character {
  return withMasteries(
    makeCharacter({
      backgroundId: 'acolyte',
      speciesChoices: { skillful: 'stealth', versatile: 'alert' },
      originFeats: { background: clericInitiate, species: null },
      classes: [classLevels('cleric', 1)],
      baseAbilityScores: abilityScores(14, 8, 13, 10, 15, 12),
      backgroundAbilityIncreases: { wis: 2, int: 1 },
      classFeatureChoices: { 'cleric-divine-order': { order: ['protector'] } },
      feats: [],
      proficiencies: {
        skillIds: ['history', 'medicine'],
        expertiseSkillIds: [],
        toolIds: [],
        backgroundToolId: null,
        languageIds: ['elvish', 'dwarvish'],
        weaponIds: [],
      },
      equipment: [
        stack('chain-shirt'),
        stack('shield'),
        stack('mace'),
        stack('amulet'),
        stack('emblem'),
        stack('priests-pack'),
        stack('calligraphers-supplies'),
        stack('book'),
        stack('parchment', 10),
        stack('robe'),
      ],
      spells: spellsOf({
        cleric: {
          cantripIds: ['guidance', 'light', 'sacred-flame'],
          preparedIds: ['bless', 'cure-wounds', 'guiding-bolt', 'healing-word'],
        },
      }),
      hitPoints: { current: 9, temporary: 0 },
      ...overrides,
    }),
    overrides,
  );
}

/** A human criminal rogue, with Expertise in Stealth and Perception and Thieves' Cant besides two languages. */
export function rogueCharacter(overrides: Partial<Character> = {}): Character {
  return withMasteries(
    makeCharacter({
      backgroundId: 'criminal',
      speciesChoices: { skillful: 'history', versatile: 'savage-attacker' },
      originFeats: { background: null, species: null },
      classes: [classLevels('rogue', 1)],
      baseAbilityScores: abilityScores(8, 15, 13, 12, 10, 14),
      backgroundAbilityIncreases: { dex: 2, con: 1 },
      feats: [],
      proficiencies: {
        skillIds: ['acrobatics', 'deception', 'insight', 'perception'],
        expertiseSkillIds: ['stealth', 'perception'],
        toolIds: [],
        backgroundToolId: null,
        languageIds: ['elvish', 'dwarvish', 'abyssal'],
        weaponIds: [],
      },
      equipment: [
        stack('leather-armor'),
        stack('dagger', 4),
        stack('shortsword'),
        stack('shortbow'),
        stack('arrows', 20),
        stack('quiver'),
        stack('thieves-tools', 2),
        stack('burglars-pack'),
        stack('crowbar'),
        stack('pouch', 2),
        stack('clothes-travelers'),
      ],
      hitPoints: { current: 10, temporary: 0 },
      ...overrides,
    }),
    overrides,
  );
}
