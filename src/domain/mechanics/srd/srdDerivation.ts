import type { Character } from '../../character/Character';
import type { DerivedStats } from '../../character/DerivedStats';
import type { RuleProfile } from '../../rules/RuleProfile';
import type { DerivationPolicy } from '../DerivationPolicy';
import { abilityModifiers, finalAbilityScores } from './abilityScores';
import { armorClass, trainedCategories } from './armorClass';
import { activeEffects } from './effects';
import { featSpells } from './featChoices';
import { maxHitPoints } from './hitPoints';
import { resolveCharacter } from './resolveCharacter';
import { initiative, passivePerception, savingThrows, skills } from './skills';
import { speed } from './speed';
import { attackBonus, classSpellcasting, pactMagic, saveDc, spellSlots } from './spellcasting';
import { attacksPerAction, weaponAttacks } from './weaponAttacks';

/** The derivation of the SRD 5.2 rules, which reads the effects the profile gives to each source. */
export const srdDerivation: DerivationPolicy = {
  derive(character: Character, profile: RuleProfile): DerivedStats {
    const resolved = resolveCharacter(character, profile);
    const effects = activeEffects(resolved);
    const scores = finalAbilityScores(resolved, effects);
    const modifiers = abilityModifiers(scores);
    const proficiencyBonus = profile.proficiencyBonusByLevel[resolved.totalLevel - 1] as number;
    const skillStats = skills(resolved, modifiers, proficiencyBonus, effects);
    const innateAbility = character.speciesSpellcastingAbility;
    const { bodyArmor } = resolved;
    const armorTrained = bodyArmor === null || trainedCategories(resolved).has(bodyArmor.category);
    return {
      totalLevel: resolved.totalLevel,
      proficiencyBonus,
      abilities: profile.abilities.map(({ id }) => ({
        id,
        score: scores.get(id) as number,
        modifier: modifiers[id],
      })),
      savingThrows: savingThrows(resolved, modifiers, proficiencyBonus, effects),
      skills: skillStats,
      passivePerception: passivePerception(skillStats),
      armorClass: armorClass(resolved, modifiers, effects),
      armorTrained,
      spellcastingBlocked: !armorTrained,
      maxHitPoints: maxHitPoints(resolved, modifiers, effects),
      initiative: initiative(modifiers, proficiencyBonus, effects),
      speed: speed(resolved, scores.get('str') as number, effects),
      weaponAttacks: weaponAttacks(resolved, modifiers, proficiencyBonus),
      attacksPerAction: attacksPerAction(effects),
      spellcasting: classSpellcasting(resolved, modifiers, proficiencyBonus),
      spellSlots: spellSlots(resolved),
      pactMagic: pactMagic(resolved),
      innateSpellcasting:
        innateAbility === null
          ? null
          : {
              abilityId: innateAbility,
              saveDc: saveDc(proficiencyBonus, modifiers[innateAbility]),
              attackBonus: attackBonus(proficiencyBonus, modifiers[innateAbility]),
            },
      featSpellcasting: featSpells(resolved).map(({ featId, choices }) => ({
        featId,
        listClassId: choices.listClassId,
        abilityId: choices.abilityId,
        saveDc: saveDc(proficiencyBonus, modifiers[choices.abilityId]),
        attackBonus: attackBonus(proficiencyBonus, modifiers[choices.abilityId]),
      })),
    };
  },
};
