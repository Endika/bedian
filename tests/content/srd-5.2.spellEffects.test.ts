import { describe, expect, it } from 'vitest';
import type { Spell, SpellDice, SpellEffect } from '../../src/domain/rules/RuleProfile';
import { spellPower } from '../../src/domain/rules/spellPower';
import { feetToMeters, formatDecimal } from '../../src/domain/shared/units';
import { realFixes } from './srd-5.2/mapping/realFixes';
import { glossary, profile, withTheSrdLayer } from './srdLayerHarness';

withTheSrdLayer();

const metres = (feet: number) => `${formatDecimal(feetToMeters(feet))} m`;
const NUMBERS = ['cero', 'un', 'dos', 'tres', 'cuatro', 'cinco', 'seis'];
const TOUCH_FEET = 5;

/** What is kept up in the hand of its caster is not cast by touch. */
const rangeOf = ({ rangeFeet, again }: SpellEffect) =>
  rangeFeet === 0 || (rangeFeet === TOUCH_FEET && again)
    ? 'Lanzador'
    : rangeFeet === TOUCH_FEET
      ? 'Toque'
      : metres(rangeFeet);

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
      const hurled = effect.kind === 'attack' && effect.hurled === true;
      expect(/arrojar la llama a una criatura/.test(spell.description), spell.id).toBe(hurled);
      if (hurled) {
        expect(spell.description).toContain(`a ${metres(effect.rangeFeet)} o menos de ti`);
        return;
      }
      expect(rangeOf(effect), spell.id).toBe(spell.range);
      const { area, nearFeet } = effect as Partial<Extract<SpellEffect, { kind: 'save' }>>;
      if (nearFeet) {
        const [, wide, near] =
          /esfera de fuego de ([\d,]+ m) de diámetro .* termine su turno a ([\d,]+ m) o menos/s.exec(
            spell.description,
          ) ?? [];
        expect(area).toEqual({ shape: 'cube', feet: 5 });
        expect([wide, near], spell.id).toEqual([metres(5), metres(nearFeet)]);
        return;
      }
      const bolt = /criaturas a ([\d,]+ m) o menos de ese punto/.exec(spell.description);
      const beam = /línea de [\d,]+ m de ancho y ([\d,]+ m) de largo/.exec(spell.description);
      const said =
        /(esfera|cilindro|cuadrado|emanación|propaga|cono|(?<!forma de )cubo|línea)[^.;]*? de ([\d,]+ m)/.exec(
          spell.description,
        );
      const shapes = { cono: 'cone', cubo: 'cube', cuadrado: 'cube', línea: 'line' };
      const shape = shapes[said?.[1] as keyof typeof shapes] ?? 'sphere';
      // The six that a healing wave reaches are chosen, not caught.
      if (effect.kind === 'heal') return;
      if (effect.kind === 'aura') {
        expect(['emanación', metres(effect.aroundFeet)], spell.id).toEqual(said?.slice(1));
        return;
      }
      expect(area && [area.shape, metres(area.feet)], spell.id).toEqual(
        said ? [shape, beam?.[1] ?? bolt?.[1] ?? said[2]] : undefined,
      );
    }),
  );

  it(
    'its dice and the kind of its damage',
    everySpell((spell, effect) => {
      const textOf = ({ count, die, plus }: SpellDice) =>
        `${count}d${die}${plus === undefined ? '' : ` \\+ ${plus}`}`;
      const { damageTypes } = glossary;
      const harm = (dice: SpellDice, damageTypeId: string) =>
        `${textOf(dice)} (de )?daño (de )?${damageTypes[damageTypeId as keyof typeof damageTypes].name}`;
      const also = effect.kind === 'save' ? effect.also : undefined;
      const around = effect.kind === 'attack' ? effect.also : undefined;
      const choice = effect.kind === 'attack' ? effect.orTypeIds : undefined;
      const nameOf = (id: string) => damageTypes[id as keyof typeof damageTypes].name;
      const adds = effect.kind === 'attack' && effect.addsModifier;
      const said = adds
        ? `daño de ${damageTypes[effect.damageTypeId as keyof typeof damageTypes].name} igual a ${textOf(effect.dice)} más tu modificador por aptitud mágica`
        : effect.kind === 'heal'
          ? effect.fixed
            ? `recupere ${effect.dice.count} puntos de golpe`
            : `${textOf(effect.dice)} más tu modificador por aptitud mágica`
          : choice
            ? `${textOf(effect.dice)} de daño del tipo (elegido|que elijas)`
            : `${harm(effect.dice, effect.damageTypeId)}${also ? ` y ${harm(also.dice, also.damageTypeId)}` : ''}`;
      expect(spell.description, spell.id).toMatch(new RegExp(said, 'i'));
      if (effect.kind !== 'heal' && !adds) {
        const kinds = spell.description.match(/(?<!\bo )\d+d\d+ (\+ \d+ )?(de )?daño/g);
        expect(kinds, spell.id).toHaveLength(also || around || effect.later ? 2 : 1);
        if (effect.later) {
          const harmed = harm(effect.later.dice, (effect as { damageTypeId: string }).damageTypeId);
          const edge = effect.later.when === 'end' ? 'final de su siguiente turno' : 'principio de';
          expect(spell.description, spell.id).toMatch(new RegExp(harmed, 'i'));
          expect(spell.description, spell.id).toContain(edge);
        }
        if (around) {
          expect(spell.description).toMatch(
            new RegExp(
              `a ${metres(around.aroundFeet)} menos de él .* ${harm(around.dice, around.damageTypeId)}`,
              'i',
            ),
          );
        }
        const kindsSaid = /ácido, [^.:]*? (?:o|u) \p{L}+/u.exec(spell.description)?.[0];
        expect(kindsSaid?.split(/, | o /).sort(), spell.id).toEqual(
          choice && [effect.damageTypeId, ...choice].map((id) => nameOf(id).toLowerCase()).sort(),
        );
      }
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
      const drains = effect.kind === 'attack' && effect.drains === true;
      expect(/recuperarás .* igual a la mitad del daño/.test(description), id).toBe(drains);
      expect(/recuper[ae]/.test(description) && !/no podrá recuperar/.test(description), id).toBe(
        effect.kind === 'heal' || drains,
      );
      // Whether who holds hot metal lets go of it is left to the game master.
      const save =
        id === 'heat-metal' ? undefined : /tirada de salvación de (\p{L}+)/u.exec(description)?.[1];
      const ability = profile.abilities.find(
        ({ id: one }) =>
          one ===
          (effect.kind === 'attack'
            ? effect.also?.abilityId
            : 'abilityId' in effect
              ? effect.abilityId
              : effect.later?.until),
      );
      expect(ability?.name, id).toBe(save);
      expect(/mitad d/.test(description), id).toBe(
        ('halfOnSuccess' in effect && effect.halfOnSuccess) ||
          ('halfOnMiss' in effect && effect.halfOnMiss) ||
          drains,
      );
      expect(/termin[ae]n? su turno|acabe su turno/.test(description), id).toBe('lasts' in effect);
      expect('conditionId' in effect, id).toBe(
        ['black-tentacles', 'ensnaring-strike'].includes(id),
      );
    }),
  );

  it(
    'what its caster may do again while it keeps it up',
    everySpell(({ id, description, castingTime }, effect) => {
      const again =
        /(acción adicional|acción de magia)[^.]*(maldecir a una nueva|transferir la marca|repetir el ataque|invocar otro|nueva línea|volver a causar|mover (?:el (?:cilindro|rayo)|la esfera))|otra vez como (acción de magia)|Como (acción de magia), puedes hacer un ataque/.exec(
          description,
        );
      const takes = again?.[1] ?? again?.[3] ?? again?.[4];
      expect(effect.again, id).toBe(takes && (takes === 'acción adicional' ? 'bonus' : 'action'));
      const readies = effect.kind === 'attack' && effect.readies === true;
      expect(readies, id).toBe(again?.[4] !== undefined && castingTime === 'Acción adicional');
    }),
  );

  it(
    'whether it is added to a blow, and against whom it does more',
    everySpell(({ id, castingTime, description }, effect) => {
      expect(effect.kind === 'smite', id).toBe(
        /tras acertar .* ataque sin armas/.test(castingTime),
      );
      expect(effect.kind === 'snare', id).toBe(
        /tras acertar a una criatura con un arma$/.test(castingTime),
      );
      const against = effect.kind === 'smite' ? effect.against : undefined;
      const said = /aumenta en (\d)d\d+ si el objetivo es (.*)\./.exec(description);
      expect(against?.count, id).toBe(said ? Number(said[1]) : undefined);
      const names = against?.creatureTypeIds.map(
        (type) => `un ${profile.creatureTypes.find((one) => one.id === type)?.name.toLowerCase()}`,
      );
      expect(names?.join(' o '), id).toBe(said?.[2]);
    }),
  );

  it(
    'what else it ends',
    everySpell(({ id, description }, effect) => {
      const said = /elimina los estados de ([^.]*) del objetivo/.exec(description)?.[1];
      const names = (effect.kind === 'heal' ? effect.cures : undefined)?.map((one) =>
        profile.conditions.find((condition) => condition.id === one)?.name.toLowerCase(),
      );
      expect(names, id).toEqual(said?.split(/, | y /));
    }),
  );

  it(
    'how it grows',
    everySpell((spell, effect) => {
      const { count, die, more } =
        (effect.kind === 'attack' ? effect.also?.dice : undefined) ?? effect.dice;
      const text = spell.higherLevel ?? '';
      const also = effect.kind === 'save' ? effect.also : undefined;
      const { later } = effect;
      expect(later?.dice.more, spell.id).toBe(
        later && /Todo el daño|tanto el inicial como el posterior/.test(text) ? more : undefined,
      );
      expect(also?.dice.more, spell.id).toBe(/aumentan en/.test(text) ? more : undefined);
      const fixed = effect.kind === 'heal' && effect.fixed === true;
      expect(/aumentan? en (\d+d\d+|\d+ por)/.exec(text)?.[1], spell.id).toBe(
        fixed ? `${more} por` : more === undefined ? undefined : `${more}d${die}`,
      );
      expect(/dos rayos a nivel 5|(rayo|dardo|relámpago) adicional/.test(text), spell.id).toBe(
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
      const { description, id } = spell;
      const said = /(tres) (?:dardos|rayos)|hasta (\p{L}+) criaturas/iu.exec(description);
      const leaps = /otros (tres) relámpagos.* a ([\d,]+ m) o menos del primero/.exec(description);
      expect(NUMBERS[(effect.targets?.count ?? 1) - (leaps ? 1 : 0)], id).toBe(
        said?.[1] ?? said?.[2] ?? leaps?.[1] ?? 'un',
      );
      const leapFeet = effect.kind === 'save' ? effect.leapFeet : undefined;
      expect(leapFeet && metres(leapFeet), id).toBe(leaps?.[2]);
    }),
  );
});
