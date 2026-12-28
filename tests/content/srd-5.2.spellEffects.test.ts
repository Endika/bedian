import { describe, expect, it } from 'vitest';
import type { Spell, SpellEffect } from '../../src/domain/rules/RuleProfile';
import { spellPower } from '../../src/domain/rules/spellPower';
import { feetToMeters, formatDecimal } from '../../src/domain/shared/units';
import { realFixes } from './srd-5.2/mapping/realFixes';
import { glossary, profile, withTheSrdLayer } from './srdLayerHarness';

withTheSrdLayer();

const metres = (feet: number) => `${formatDecimal(feetToMeters(feet))} m`;
const NUMBERS = ['cero', 'un', 'dos', 'tres', 'cuatro', 'cinco', 'seis'];
const TOUCH_FEET = 5;

const rangeOf = ({ rangeFeet }: SpellEffect) =>
  rangeFeet === 0 ? 'Lanzador' : rangeFeet === TOUCH_FEET ? 'Toque' : metres(rangeFeet);

const everySpell = (check: (spell: Spell, effect: SpellEffect) => void) => () => {
  const resolved = profile.spells.filter(({ effect }) => effect !== undefined);
  expect(resolved).toHaveLength(Object.keys(realFixes.spellEffects).length);
  for (const spell of resolved) check(spell, spell.effect as SpellEffect);
};

/** Each spell against its own official text, to catch a slip in the table. */
describe('what the server rolls for a spell is what its text says', () => {
  it(
    'its range and its area',
    everySpell((spell, effect) => {
      expect(rangeOf(effect), spell.id).toBe(spell.range);
      const area = effect.kind === 'save' ? effect.area : undefined;
      const said = /(esfera|cono|cubo|línea)[^.;]*? de ([\d,]+ m)/.exec(spell.description);
      const shapes = { sphere: 'esfera', cone: 'cono', cube: 'cubo', line: 'línea' };
      expect(area ? [shapes[area.shape], metres(area.feet)] : undefined, spell.id).toEqual(
        said ? [said[1], said[2]] : undefined,
      );
    }),
  );

  it(
    'its dice and the kind of its damage',
    everySpell((spell, effect) => {
      const { count, die, plus } = effect.dice;
      const dice = `${count}d${die}${plus === undefined ? '' : ` + ${plus}`}`;
      const { damageTypes } = glossary;
      const said =
        effect.kind === 'heal'
          ? `${dice} más tu modificador por aptitud mágica`
          : `${dice} de daño (de )?${damageTypes[effect.damageTypeId as keyof typeof damageTypes].name}`;
      expect(spell.description, spell.id).toMatch(new RegExp(said.replaceAll(' + ', ' \\+ '), 'i'));
    }),
  );

  it(
    'whether it is an attack, a save or neither',
    everySpell((spell, effect) => {
      const { description, id } = spell;
      expect(/ataque de conjuro/.test(description), id).toBe(effect.kind === 'attack');
      expect(/ataque de conjuro cuerpo a cuerpo/.test(description), id).toBe(
        effect.kind === 'attack' && effect.melee === true,
      );
      expect(/recupera/.test(description) && !/no podrá recuperar/.test(description), id).toBe(
        effect.kind === 'heal',
      );
      const save = /tirada de salvación de (\p{L}+)/u.exec(description)?.[1];
      const ability = profile.abilities.find(
        (one) => effect.kind === 'save' && one.id === effect.abilityId,
      );
      expect(ability?.name, id).toBe(save);
      expect(/mitad d/.test(description), id).toBe(effect.kind === 'save' && effect.halfOnSuccess);
    }),
  );

  it(
    'how it grows',
    everySpell((spell, effect) => {
      const { count, die, more } = effect.dice;
      const text = spell.higherLevel as string;
      expect(/aumenta en (\d+d\d+)/.exec(text)?.[1], spell.id).toBe(
        more === undefined ? undefined : `${more}d${die}`,
      );
      expect(/dos rayos a nivel 5|(rayo|dardo) adicional/.test(text), spell.id).toBe(
        effect.targets?.more === 1,
      );
      const levels = [...text.matchAll(/(\d+) \((\d+d\d+)\)/g)];
      expect(levels, spell.id).toHaveLength(spell.level === 0 && more ? 3 : 0);
      for (const [, characterLevel, dice] of levels) {
        const at = { characterLevel: Number(characterLevel), slotLevel: 0 };
        expect(spellPower(spell, effect, at).dice, spell.id).toBe(dice);
      }
      expect(count, spell.id).toBeGreaterThan(0);
    }),
  );

  it(
    'how many it reaches',
    everySpell((spell, effect) => {
      const said = /(tres) (?:dardos|rayos)|Hasta (\p{L}+) criaturas/u.exec(spell.description);
      expect(NUMBERS[effect.targets?.count ?? 1], spell.id).toBe(said?.[1] ?? said?.[2] ?? 'un');
    }),
  );
});
