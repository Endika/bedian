import { describe, expect, it } from 'vitest';
import type { Character } from '../../../../src/domain/character/Character';
import { resolveCharacter } from '../../../../src/domain/mechanics/srd/resolveCharacter';
import { srdDerivation } from '../../../../src/domain/mechanics/srd/srdDerivation';
import type { Effect, RuleProfile } from '../../../../src/domain/rules/RuleProfile';
import {
  abilityScoreImprovement,
  abilityScores,
  classLevels,
  feat,
  makeCharacter,
  srdProfile,
  worn,
} from '../../character/characterFixtures';

const profile: RuleProfile = await srdProfile();

const derive = (character: Character, against: RuleProfile = profile) =>
  srdDerivation.derive(character, against);

const withEffects = (id: string, effects: readonly Effect[]): RuleProfile => ({
  ...profile,
  effects: [...profile.effects.filter((entry) => entry.id !== id), { id, effects }],
});

const scoresOf = (character: Character) =>
  Object.fromEntries(derive(character).abilities.map(({ id, score }) => [id, score]));

const skill = (character: Character, id: string) =>
  derive(character).skills.find(({ skillId }) => skillId === id);

describe('Barbarian: Fast Movement and Unarmored Defense', () => {
  const barbarian = (level: number, gear: string[], str = 15) =>
    makeCharacter({
      classes: [classLevels('barbarian', level)],
      baseAbilityScores: abilityScores(str, 13, 14, 8, 10, 12),
      equipment: gear.map(worn),
    });

  it('has 3 m more of speed from level 5, whatever shield it holds', () => {
    expect(derive(barbarian(4, [])).speed).toBe(9);
    expect(derive(barbarian(5, [])).speed).toBe(12);
    expect(derive(barbarian(5, ['shield'])).speed).toBe(12);
    expect(derive(barbarian(5, ['hide-armor'])).speed).toBe(12);
  });

  it('reaches 24 in Strength and 20 in Constitution with Primal Champion at level 20', () => {
    const champion = makeCharacter({
      classes: [classLevels('barbarian', 20)],
      baseAbilityScores: abilityScores(20, 10, 16, 10, 10, 10),
    });
    expect(scoresOf(champion)).toEqual({ str: 24, dex: 10, con: 20, int: 10, wis: 10, cha: 10 });
    expect(scoresOf({ ...champion, classes: [classLevels('barbarian', 19)] })).toEqual({
      str: 20,
      dex: 10,
      con: 16,
      int: 10,
      wis: 10,
      cha: 10,
    });
  });

  it('adds Primal Champion to the scores after the feats and their cap of 20', () => {
    const stats = scoresOf(
      makeCharacter({
        classes: [classLevels('barbarian', 20)],
        baseAbilityScores: abilityScores(18, 10, 10, 10, 10, 10),
        feats: [
          abilityScoreImprovement('barbarian', 4, { str: 2 }),
          abilityScoreImprovement('barbarian', 8, { str: 2 }),
        ],
      }),
    );
    expect(stats.str).toBe(24);
  });
});

describe('Monk: Body and Mind and Disciplined Survivor', () => {
  const monk = (level: number) =>
    makeCharacter({
      classes: [classLevels('monk', level)],
      baseAbilityScores: abilityScores(10, 18, 10, 10, 14, 10),
    });

  it('adds 4 to Dexterity and Wisdom at level 20, up to 25', () => {
    expect(scoresOf(monk(20))).toEqual({ str: 10, dex: 22, con: 10, int: 10, wis: 18, cha: 10 });
    expect(scoresOf(monk(19))).toEqual({ str: 10, dex: 18, con: 10, int: 10, wis: 14, cha: 10 });
  });

  it('adds the proficiency bonus to the saves it was not proficient in', () => {
    // Proficiency bonus 5 at level 14; Constitution 10.
    expect(derive(monk(14)).savingThrows[2]).toEqual({
      abilityId: 'con',
      proficient: true,
      bonus: 5,
    });
  });
});

describe('Rogue: Slippery Mind', () => {
  const rogue = (level: number) =>
    makeCharacter({
      classes: [classLevels('rogue', level)],
      baseAbilityScores: abilityScores(10, 16, 12, 14, 12, 8),
    });

  it('adds Wisdom and Charisma saves from level 15', () => {
    const proficient = (level: number) =>
      derive(rogue(level))
        .savingThrows.filter((save) => save.proficient)
        .map(({ abilityId }) => abilityId);
    expect(proficient(14)).toEqual(['dex', 'int']);
    expect(proficient(15)).toEqual(['dex', 'int', 'wis', 'cha']);
    // Proficiency bonus 5: Wisdom +1 and Charisma -1.
    expect(derive(rogue(15)).savingThrows.slice(4)).toEqual([
      { abilityId: 'wis', proficient: true, bonus: 6 },
      { abilityId: 'cha', proficient: true, bonus: 4 },
    ]);
  });
});

describe('Paladin: Aura of Protection', () => {
  const paladin = (level: number, charisma: number) =>
    makeCharacter({
      classes: [classLevels('paladin', level)],
      baseAbilityScores: abilityScores(10, 10, 10, 10, 12, charisma),
    });

  it('adds the Charisma modifier to every saving throw from level 6', () => {
    // Proficiency bonus 3, Charisma 16 is +3: Strength 0 + 3, Wisdom +1 + 3 + 3.
    const saves = derive(paladin(6, 16)).savingThrows;
    expect(saves[0]).toEqual({ abilityId: 'str', proficient: false, bonus: 3 });
    expect(saves[4]).toEqual({ abilityId: 'wis', proficient: true, bonus: 7 });
    expect(derive(paladin(5, 16)).savingThrows[0]?.bonus).toBe(0);
  });

  it('adds at least +1', () => {
    expect(derive(paladin(6, 8)).savingThrows[0]?.bonus).toBe(1);
    expect(derive(paladin(6, 10)).savingThrows[0]?.bonus).toBe(1);
    expect(derive(paladin(6, 12)).savingThrows[0]?.bonus).toBe(1);
    expect(derive(paladin(6, 14)).savingThrows[0]?.bonus).toBe(2);
  });
});

describe('Draconic Sorcery: Draconic Resilience', () => {
  const sorcerer = (level: number, subclassId: string | null, gear: string[] = []) =>
    makeCharacter({
      classes: [classLevels('sorcerer', level, { subclassId })],
      baseAbilityScores: abilityScores(10, 14, 14, 10, 10, 16),
      equipment: gear.map(worn),
    });

  it('adds 1 hit point per sorcerer level from level 3', () => {
    // Con +2: 6 + 2, then 4 + 2 per level.
    expect(derive(sorcerer(2, 'draconic-sorcery')).maxHitPoints).toBe(14);
    expect(derive(sorcerer(3, 'draconic-sorcery')).maxHitPoints).toBe(8 + 12 + 3);
    expect(derive(sorcerer(5, 'draconic-sorcery')).maxHitPoints).toBe(37);
  });

  it('gives nothing before level 3, without the subclass, or in armor', () => {
    expect(derive(sorcerer(2, 'draconic-sorcery')).armorClass).toEqual({
      value: 12,
      source: 'unarmored',
    });
    expect(derive(sorcerer(5, null))).toMatchObject({
      maxHitPoints: 32,
      armorClass: { value: 12, source: 'unarmored' },
    });
    expect(derive(sorcerer(5, 'draconic-sorcery', ['leather-armor'])).armorClass).toEqual({
      value: 13,
      source: 'armor',
    });
  });
});

describe('species traits', () => {
  const dwarf = (level: number, species = 'dwarf') =>
    makeCharacter({
      speciesId: species,
      classes: [classLevels('fighter', level)],
      baseAbilityScores: abilityScores(10, 10, 10, 10, 10, 10),
    });

  it('adds 1 hit point per level with Dwarven Toughness', () => {
    expect(derive(dwarf(1)).maxHitPoints).toBe(10 + 1);
    expect(derive(dwarf(5)).maxHitPoints).toBe(39);
    expect(derive(dwarf(5, 'human')).maxHitPoints).toBe(34);
  });

  it('adds 1 hit point per character level, not per level of the class, in a multiclass character', () => {
    const mixed = makeCharacter({
      speciesId: 'dwarf',
      classes: [classLevels('fighter', 2), classLevels('wizard', 3)],
    });
    // Fighter 10 + 6, wizard 3 x 4, and 5 levels of toughness.
    expect(derive(mixed).maxHitPoints).toBe(10 + 6 + 12 + 5);
  });
});

describe('origin feats', () => {
  const dexterous = abilityScores(10, 14, 10, 10, 10, 10);

  it('has the origin feat of the background without listing it: Alert adds the proficiency bonus to initiative', () => {
    const criminal = makeCharacter({ backgroundId: 'criminal', baseAbilityScores: dexterous });
    expect(derive(criminal).initiative).toBe(4);
    expect(derive(makeCharacter({ baseAbilityScores: dexterous })).initiative).toBe(2);
  });
});

describe('Bard: Jack of All Trades', () => {
  const bard = (level: number, overrides: Partial<Character> = {}) =>
    makeCharacter({
      classes: [classLevels('bard', level)],
      baseAbilityScores: abilityScores(10, 14, 10, 10, 12, 16),
      proficiencies: {
        skillIds: ['persuasion'],
        expertiseSkillIds: ['deception'],
        toolIds: [],
        backgroundToolId: null,
        languageIds: [],
        weaponIds: [],
      },
      ...overrides,
    });

  it('adds half the proficiency bonus, rounded down, to the skills without proficiency from level 2', () => {
    // Level 5, proficiency bonus 3: half is 1.
    expect(skill(bard(5), 'acrobatics')).toEqual({
      skillId: 'acrobatics',
      abilityId: 'dex',
      proficiency: 'half',
      bonus: 2 + 1,
    });
    expect(skill(bard(5), 'perception')).toMatchObject({ proficiency: 'half', bonus: 1 + 1 });
    // Level 2, proficiency bonus 2: half is 1.
    expect(skill(bard(2), 'acrobatics')).toMatchObject({ proficiency: 'half', bonus: 3 });
  });
});

describe('the Defense fighting style', () => {
  const fighter = (gear: string[], feats = [feat('defense')]) =>
    makeCharacter({
      classes: [classLevels('fighter', 1)],
      baseAbilityScores: abilityScores(10, 14, 10, 10, 10, 10),
      equipment: gear.map(worn),
      feats,
    });

  it('adds 1 to the armor class while armor is worn', () => {
    expect(derive(fighter(['chain-mail'])).armorClass).toEqual({ value: 17, source: 'armor' });
    expect(derive(fighter(['leather-armor'])).armorClass.value).toBe(14);
    expect(derive(fighter(['chain-mail', 'shield'])).armorClass.value).toBe(19);
    expect(derive(fighter(['chain-mail'], [])).armorClass.value).toBe(16);
  });
});

describe('feats and ability scores', () => {
  const at = (base: number, feats: Character['feats'], background = {}) =>
    scoresOf(
      makeCharacter({
        baseAbilityScores: abilityScores(base, 10, 10, 10, 10, 10),
        backgroundAbilityIncreases: background,
        feats,
      }),
    ).str;
  const boon = (increases: Character['feats'][number]['abilityIncreases']) =>
    feat('boon-of-fate', { abilityIncreases: increases });
  const asi = (increases: Character['feats'][number]['abilityIncreases']) =>
    abilityScoreImprovement('fighter', 4, increases);

  it('adds the increases of an Ability Score Improvement up to 20', () => {
    expect(at(14, [asi({ str: 2 })])).toBe(16);
    expect(at(19, [asi({ str: 2 })])).toBe(20);
    expect(at(20, [asi({ str: 2 })])).toBe(20);
    expect(at(18, [asi({ str: 2 }), asi({ str: 2 })])).toBe(20);
  });

  it('takes nothing from a score already above the cap', () => {
    expect(at(22, [asi({ str: 2 })])).toBe(22);
  });

  it('applies the feats in order, each with its own cap', () => {
    expect(at(20, [asi({ str: 2 }), boon({ str: 1 })])).toBe(21);
    expect(at(20, [boon({ str: 1 }), asi({ str: 2 })])).toBe(21);
  });
});

describe('armor training', () => {
  const wearing = (classes: Character['classes'], gear: string[]) =>
    derive(makeCharacter({ classes, equipment: gear.map(worn) }));

  it('is true without armor and with the armor of the class', () => {
    expect(wearing([classLevels('wizard', 1)], [])).toMatchObject({
      armorTrained: true,
      spellcastingBlocked: false,
    });
    expect(wearing([classLevels('fighter', 1)], ['plate-armor'])).toMatchObject({
      armorTrained: true,
      spellcastingBlocked: false,
    });
  });
});

describe('effects as data', () => {
  it('lets a profile that adds an effect change the numbers without new rules', () => {
    const toughAlert = withEffects('alert', [
      { kind: 'initiative', add: 'proficiency' },
      { kind: 'max-hp', perLevel: 2, scope: 'character' },
    ]);
    const criminal = makeCharacter({
      backgroundId: 'criminal',
      classes: [classLevels('fighter', 3)],
    });
    expect(derive(criminal, toughAlert).maxHitPoints).toBe(derive(criminal).maxHitPoints + 6);
  });

  it('keeps an effect for a level of its class that the character has not reached', () => {
    const late = withEffects('barbarian-rage', [
      { kind: 'max-hp', perLevel: 1, scope: 'class', minClassLevel: 3 },
    ]);
    const barbarian = (level: number) =>
      makeCharacter({ classes: [classLevels('barbarian', level)] });
    const plain = (level: number) => derive(barbarian(level)).maxHitPoints;
    expect(derive(barbarian(2), late).maxHitPoints).toBe(plain(2));
    expect(derive(barbarian(3), late).maxHitPoints).toBe(plain(3) + 3);
    const mixed = makeCharacter({
      classes: [classLevels('barbarian', 2), classLevels('fighter', 5)],
    });
    expect(derive(mixed, late).maxHitPoints).toBe(derive(mixed).maxHitPoints);
  });

  it('never takes the base speed below that of the species', () => {
    const slow = withEffects('alert', [{ kind: 'base-speed', metres: 6 }]);
    expect(derive(makeCharacter({ backgroundId: 'criminal' }), slow).speed).toBe(9);
    const fast = withEffects('alert', [{ kind: 'base-speed', metres: 12 }]);
    expect(derive(makeCharacter({ backgroundId: 'criminal' }), fast).speed).toBe(12);
  });
});

describe('Ranger: Roving', () => {
  const ranger = (level: number, gear: string[] = []) =>
    makeCharacter({
      classes: [classLevels('ranger', level)],
      baseAbilityScores: abilityScores(13, 10, 10, 10, 10, 10),
      equipment: gear.map(worn),
    });

  it('adds 3 m of speed from level 6 unless heavy armor is worn', () => {
    expect(derive(ranger(5)).speed).toBe(9);
    expect(derive(ranger(6)).speed).toBe(12);
    expect(derive(ranger(6, ['chain-mail'])).speed).toBe(9);
    expect(derive(ranger(6, ['breastplate', 'shield'])).speed).toBe(12);
  });
});

describe('class feature options', () => {
  const cleric = (order: string | null, gear: string[], wisdom = 16, level = 1) =>
    makeCharacter({
      classes: [classLevels('cleric', level)],
      baseAbilityScores: abilityScores(15, 10, 10, 14, wisdom, 10),
      classFeatureChoices: order === null ? {} : { 'cleric-divine-order': { order: [order] } },
      equipment: gear.map(worn),
    });

  it('trains the Protector in heavy armor, so it can cast in plate', () => {
    expect(derive(cleric('protector', ['plate-armor']))).toMatchObject({
      armorTrained: true,
      spellcastingBlocked: false,
    });
    expect(derive(cleric('thaumaturge', ['plate-armor']))).toMatchObject({
      armorTrained: false,
      spellcastingBlocked: true,
    });
    expect(derive(cleric(null, ['plate-armor'])).armorTrained).toBe(false);
  });

  it('gives the Warden medium armor and the Magician Arcana and Nature', () => {
    const druid = (order: string, gear: string[]) =>
      derive(
        makeCharacter({
          classes: [classLevels('druid', 1)],
          baseAbilityScores: abilityScores(10, 10, 10, 14, 16, 10),
          classFeatureChoices: { 'druid-primal-order': { order: [order] } },
          equipment: gear.map(worn),
        }),
      );
    expect(druid('warden', ['breastplate']).armorTrained).toBe(true);
    expect(druid('warden', ['plate-armor']).armorTrained).toBe(false);
    expect(druid('magician', ['breastplate']).armorTrained).toBe(false);
    expect(druid('magician', []).skills.find(({ skillId }) => skillId === 'nature')?.bonus).toBe(5);
    expect(druid('magician', []).skills.find(({ skillId }) => skillId === 'religion')?.bonus).toBe(
      2,
    );
    expect(druid('warden', []).skills.find(({ skillId }) => skillId === 'nature')?.bonus).toBe(2);
  });

  it('keeps an option of a feature the level has not reached out of the numbers', () => {
    const early = makeCharacter({
      classes: [classLevels('cleric', 5)],
      classFeatureChoices: { 'cleric-blessed-strikes': { strikes: ['divine-strike'] } },
    });
    expect(resolveCharacter(early, profile).featureOptions).toEqual([]);
    const reached = { ...early, classes: [classLevels('cleric', 7)] };
    expect(resolveCharacter(reached, profile).featureOptions).toHaveLength(1);
  });
});

describe('what the effects read from their fields', () => {
  it('adds an armor class bonus always, or only with armor, as the effect says', () => {
    const bonus = (when: 'armored' | 'always') =>
      withEffects('defense', [{ kind: 'ac-bonus', value: 1, when }]);
    const fighter = (gear: string[]) =>
      makeCharacter({ equipment: gear.map(worn), feats: [feat('defense')] });
    expect(derive(fighter([]), bonus('always')).armorClass.value).toBe(11);
    expect(derive(fighter([]), bonus('armored')).armorClass.value).toBe(10);
    expect(derive(fighter(['leather-armor']), bonus('armored')).armorClass.value).toBe(12);
    expect(derive(fighter(['leather-armor']), bonus('always')).armorClass.value).toBe(12);
  });

  it('adds the whole or half the proficiency bonus to initiative, and not both', () => {
    const initiativeWith = (...add: ('proficiency' | 'half-proficiency')[]) =>
      derive(
        makeCharacter({ backgroundId: 'criminal', classes: [classLevels('fighter', 5)] }),
        withEffects(
          'alert',
          add.map((value) => ({ kind: 'initiative', add: value })),
        ),
      ).initiative;
    expect(initiativeWith('proficiency')).toBe(3);
    expect(initiativeWith('half-proficiency')).toBe(1);
    expect(initiativeWith('half-proficiency', 'proficiency')).toBe(3);
    expect(initiativeWith('proficiency', 'half-proficiency')).toBe(3);
    expect(initiativeWith()).toBe(0);
  });

  it('counts the levels of the character for a source that is a class feature when the effect says so', () => {
    const rage = withEffects('barbarian-rage', [
      { kind: 'max-hp', perLevel: 1, scope: 'character' },
    ]);
    const mixed = makeCharacter({
      classes: [classLevels('barbarian', 2), classLevels('fighter', 5)],
    });
    expect(derive(mixed, rage).maxHitPoints).toBe(derive(mixed).maxHitPoints + 7);
    const perClass = withEffects('barbarian-rage', [
      { kind: 'max-hp', perLevel: 1, scope: 'class' },
    ]);
    expect(derive(mixed, perClass).maxHitPoints).toBe(derive(mixed).maxHitPoints + 2);
  });
});

describe('what the feats the character took gave it', () => {
  const skilled = (skillIds: string[]) =>
    makeCharacter({
      speciesChoices: { versatile: 'skilled' },
      originFeats: {
        background: null,
        species: { kind: 'proficiencies', skillIds, toolIds: ['dice'] },
      },
    });

  it('are the skills of Skilled, as proficiencies', () => {
    expect(skill(skilled(['stealth', 'history']), 'stealth')?.proficiency).toBe('proficient');
    expect(skill(skilled(['stealth', 'history']), 'history')?.proficiency).toBe('proficient');
    expect(skill(skilled(['stealth', 'history']), 'arcana')?.proficiency).toBe('none');
    expect(skill(makeCharacter(), 'stealth')?.proficiency).toBe('none');
  });
});
