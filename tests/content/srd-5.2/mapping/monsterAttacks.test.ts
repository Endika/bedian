import { describe, expect, it } from 'vitest';
import {
  attackFrom,
  attacksPerActionFrom,
  damageFrom,
  saveFrom,
} from '../../../../src/content/srd-5.2/mapping/monsterAttacks';
import { realGlossary } from './realGlossary';

const attack = (text: string) => attackFrom(text, realGlossary);
const save = (text: string) => saveFrom(text, realGlossary);

describe('damageFrom', () => {
  it('reads the dice of an amount and the id of its type', () => {
    expect(damageFrom('7 (1d8 + 3) de daño cortante.', realGlossary)).toEqual([
      { dice: '1d8+3', damageTypeId: 'slashing' },
    ]);
  });

  it('reads a negative modifier with a plain minus', () => {
    expect(damageFrom('3 (1d4 − 1) de daño perforante', realGlossary)).toEqual([
      { dice: '1d4-1', damageTypeId: 'piercing' },
    ]);
  });

  it('adds a fixed amount after dice', () => {
    expect(
      damageFrom('5 (1d4 + 3) de daño cortante más 2 de daño necrótico.', realGlossary),
    ).toEqual([
      { dice: '1d4+3', damageTypeId: 'slashing' },
      { dice: '2', damageTypeId: 'necrotic' },
    ]);
  });

  it('reads nothing from a text that does not start with an amount of a known type', () => {
    expect(damageFrom('el objetivo tendrá el estado de agarrado.', realGlossary)).toEqual([]);
    expect(damageFrom('28 (8d6) de daño del tipo elegido.', realGlossary)).toEqual([]);
    expect(damageFrom('28 (8d6) de daño fuegoso.', realGlossary)).toEqual([]);
    expect(damageFrom('Acierto: 5 de daño cortante', realGlossary)).toEqual([]);
  });

  it('does not read a second amount that is not joined with "más"', () => {
    expect(damageFrom('5 de daño cortante,,,,,3 de daño de fuego', realGlossary)).toEqual([
      { dice: '5', damageTypeId: 'slashing' },
    ]);
  });
});

describe('attackFrom', () => {
  it('reads a melee attack', () => {
    expect(
      attack(
        'Tirada de ataque cuerpo a cuerpo: +4, alcance 1,5 m. Acierto: 5 (1d6 + 2) de daño perforante.',
      ),
    ).toEqual({
      range: 'melee',
      bonus: 4,
      reachMetres: 1.5,
      normalMetres: null,
      longMetres: null,
      damage: [{ dice: '1d6+2', damageTypeId: 'piercing' }],
    });
  });

  it('reads a ranged attack with a normal and a long distance', () => {
    expect(
      attack(
        'Tirada de ataque a distancia: +5, alcance 24/96 m. Acierto: 7 (1d8 + 3) de daño perforante.',
      ),
    ).toEqual({
      range: 'ranged',
      bonus: 5,
      reachMetres: null,
      normalMetres: 24,
      longMetres: 96,
      damage: [{ dice: '1d8+3', damageTypeId: 'piercing' }],
    });
  });

  it('reads a ranged attack with a single distance', () => {
    expect(
      attack('Tirada de ataque a distancia: +5, alcance 9 m. Acierto: 2 de daño de fuego.'),
    ).toEqual({
      range: 'ranged',
      bonus: 5,
      reachMetres: null,
      normalMetres: 9,
      longMetres: null,
      damage: [{ dice: '2', damageTypeId: 'fire' }],
    });
  });

  it('reads an attack that is melee or ranged', () => {
    expect(
      attack(
        'Tirada de ataque cuerpo a cuerpo o a distancia: +6, alcance 1,5 m o 9/36 m a distancia. Acierto: 11 (2d6 + 4) de daño perforante.',
      ),
    ).toEqual({
      range: 'both',
      bonus: 6,
      reachMetres: 1.5,
      normalMetres: 9,
      longMetres: 36,
      damage: [{ dice: '2d6+4', damageTypeId: 'piercing' }],
    });
  });

  it('reads an attack that is melee or ranged with a single ranged distance', () => {
    expect(
      attack(
        'Tirada de ataque cuerpo a cuerpo o a distancia: +4, alcance 1,5 m o 6 m a distancia. Acierto: 3 de daño cortante.',
      ),
    ).toMatchObject({ range: 'both', reachMetres: 1.5, normalMetres: 6, longMetres: null });
  });

  it('reads nothing from an attack whose distances it cannot read', () => {
    const hit = ' Acierto: 5 de daño cortante.';
    expect(attack(`Tirada de ataque cuerpo a cuerpo: +4, alcance 1,5 pies.${hit}`)).toBeNull();
    expect(attack(`Tirada de ataque cuerpo a cuerpo: +4, alcance 3/9 m.${hit}`)).toBeNull();
    expect(attack(`Tirada de ataque a distancia: +4, alcance cerca.${hit}`)).toBeNull();
    expect(
      attack(`Tirada de ataque cuerpo a cuerpo o a distancia: +4, alcance 1,5 m.${hit}`),
    ).toBeNull();
    expect(
      attack(
        `Tirada de ataque cuerpo a cuerpo o a distancia: +4, alcance 3/9 m o 9 m a distancia.${hit}`,
      ),
    ).toBeNull();
    expect(
      attack(
        `Tirada de ataque cuerpo a cuerpo o a distancia: +4, alcance 1,5 m o cerca a distancia.${hit}`,
      ),
    ).toBeNull();
    expect(
      attack(
        `Tirada de ataque cuerpo a cuerpo o a distancia: +4, alcance 1,5 m o 9 m o 12 m a distancia.${hit}`,
      ),
    ).toBeNull();
    expect(attack('Tirada de ataque cuerpo a cuerpo: +4, alcance 1,5 m. Sin acierto.')).toBeNull();
    expect(
      attack(
        `Tirada de ataque cuerpo a cuerpo o a distancia: +4, alcance cerca o 9 m a distancia.${hit}`,
      ),
    ).toBeNull();
    expect(
      attack(
        `Tirada de ataque cuerpo a cuerpo o a distancia: +4, alcance 1,5 m o 9 a distancia m.${hit}`,
      ),
    ).toBeNull();
  });
});

describe('saveFrom', () => {
  it('reads the ability, the difficulty, the damage on a failure and the half on a success', () => {
    expect(
      save(
        'Tirada de salvación de Destreza: CD 21, todas las criaturas en un cono de 18 m. Fallo: 59 (17d6) de daño de fuego. Éxito: la mitad del daño.',
      ),
    ).toEqual({
      abilityId: 'dex',
      dc: 21,
      damage: [{ dice: '17d6', damageTypeId: 'fire' }],
      halfOnSuccess: true,
    });
  });

  it('keeps a save whose failure has no damage of its own', () => {
    expect(
      save(
        'Tirada de salvación de Fuerza: CD 14, una criatura. Fallo: el objetivo tendrá el estado de derribado.',
      ),
    ).toEqual({ abilityId: 'str', dc: 14, damage: [], halfOnSuccess: false });
  });

  it('keeps a save without a failure effect', () => {
    expect(save('Tirada de salvación de Fuerza: CD 14, una criatura.')).toEqual({
      abilityId: 'str',
      dc: 14,
      damage: [],
      halfOnSuccess: false,
    });
  });

  it('reads nothing from a text that is no saving throw', () => {
    expect(save('El goblin se esconde.')).toBeNull();
    expect(save('Hace una Tirada de salvación de Destreza: CD 13.')).toBeNull();
    expect(save('Tirada de salvación de Suerte: CD 13, una criatura.')).toBeNull();
    expect(save('Tirada de salvación de Destreza: sin CD.')).toBeNull();
  });
});

describe('attacksPerActionFrom', () => {
  it('reads the count that the text states', () => {
    expect(attacksPerActionFrom('El oso lechuza realiza dos ataques de desgarro.')).toBe(2);
    expect(attacksPerActionFrom('El dragón realiza tres ataques de desgarro.')).toBe(3);
    expect(attacksPerActionFrom('El mago realiza cuatro ataques con su estallido.')).toBe(4);
    expect(attacksPerActionFrom('El hezrou hace tres ataques de desgarro.')).toBe(3);
    expect(
      attacksPerActionFrom(
        'El manto realiza la acción de adherirse y lleva a cabo dos ataques con su cola.',
      ),
    ).toBe(2);
  });
});
