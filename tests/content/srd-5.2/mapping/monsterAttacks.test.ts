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

  it('reads an amount without dice as the amount', () => {
    expect(damageFrom('1 de daño perforante', realGlossary)).toEqual([
      { dice: '1', damageTypeId: 'piercing' },
    ]);
  });

  it('reads the types that the text writes with "de"', () => {
    expect(damageFrom('2 (1d4) de daño de fuego', realGlossary)).toEqual([
      { dice: '1d4', damageTypeId: 'fire' },
    ]);
  });

  it('adds the amounts joined with "más"', () => {
    expect(
      damageFrom('13 (1d10 + 8) de daño cortante más 5 (2d4) de daño de fuego.', realGlossary),
    ).toEqual([
      { dice: '1d10+8', damageTypeId: 'slashing' },
      { dice: '2d4', damageTypeId: 'fire' },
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

  it('leaves out the extra amount that depends on a condition', () => {
    expect(
      damageFrom(
        '7 (1d8 + 3) de daño cortante más 3 (1d6) de daño cortante si la tirada de ataque tenía ventaja.',
        realGlossary,
      ),
    ).toEqual([{ dice: '1d8+3', damageTypeId: 'slashing' }]);
  });

  it('stops at an alternative or an effect that follows', () => {
    expect(
      damageFrom('9 (2d4 + 4) de daño perforante o 14 (4d4 + 4) si está maltrecho.', realGlossary),
    ).toEqual([{ dice: '2d4+4', damageTypeId: 'piercing' }]);
    expect(
      damageFrom(
        '5 (1d6 + 2) de daño perforante y el objetivo tendrá el estado de envenenado.',
        realGlossary,
      ),
    ).toEqual([{ dice: '1d6+2', damageTypeId: 'piercing' }]);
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

  it('does not stop after "más" with nothing readable', () => {
    expect(damageFrom('5 de daño cortante más el estado de agarrado.', realGlossary)).toEqual([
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

  it('reads a reach in whole metres', () => {
    expect(
      attack('Tirada de ataque cuerpo a cuerpo: +14, alcance 3 m. Acierto: 5 de daño cortante.')
        ?.reachMetres,
    ).toBe(3);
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

  it('reads the attacks with a remark after the bonus', () => {
    const rest = ', alcance 1,5 m. Acierto: 5 de daño cortante.';
    expect(
      attack(
        `Tirada de ataque cuerpo a cuerpo: +4 (con ventaja si el osgo tiene agarrado al objetivo)${rest}`,
      )?.bonus,
    ).toBe(4);
    expect(attack(`Tirada de ataque cuerpo a cuerpo: +11 a acertar${rest}`)?.bonus).toBe(11);
  });

  it('keeps an attack whose hit does no damage, with no damage', () => {
    expect(
      attack(
        'Tirada de ataque cuerpo a cuerpo: +7, alcance 18 m. Acierto: el objetivo tendrá el estado de agarrado.',
      ),
    ).toEqual({
      range: 'melee',
      bonus: 7,
      reachMetres: 18,
      normalMetres: null,
      longMetres: null,
      damage: [],
    });
  });

  it('reads nothing from a text that is no attack roll', () => {
    expect(attack('El goblin se esconde.')).toBeNull();
    expect(
      attack(
        'Usa la Tirada de ataque cuerpo a cuerpo: +4, alcance 1,5 m. Acierto: 5 de daño cortante.',
      ),
    ).toBeNull();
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

  it('reads "solo la mitad" as half too', () => {
    expect(
      save(
        'Tirada de salvación de Constitución: CD 15, una criatura. Fallo: 9 (2d8) de daño de frío y la velocidad se reducirá. Éxito: solo la mitad del daño.',
      ),
    ).toEqual({
      abilityId: 'con',
      dc: 15,
      damage: [{ dice: '2d8', damageTypeId: 'cold' }],
      halfOnSuccess: true,
    });
  });

  it('reads the damage after the first failure', () => {
    expect(
      save(
        'Tirada de salvación de Sabiduría: CD 11, una criatura. Primer fallo: 4 (1d8) de daño psíquico.',
      ),
    ).toMatchObject({
      abilityId: 'wis',
      damage: [{ dice: '1d8', damageTypeId: 'psychic' }],
      halfOnSuccess: false,
    });
  });

  it('reads the six abilities', () => {
    const abilityOf = (name: string) =>
      save(`Tirada de salvación de ${name}: CD 10, una criatura.`)?.abilityId;
    expect(
      ['Fuerza', 'Destreza', 'Constitución', 'Inteligencia', 'Sabiduría', 'Carisma'].map(abilityOf),
    ).toEqual(['str', 'dex', 'con', 'int', 'wis', 'cha']);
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

const count2 = attacksPerActionFrom;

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

  it('adds the attacks of each part of the sentence', () => {
    const count = (text: string) => attacksPerActionFrom(text);
    expect(count('El oso realiza un ataque de mordisco y uno con sus garras.')).toBe(2);
    expect(count('El balor realiza un ataque con su látigo y un ataque con su hoja.')).toBe(2);
    expect(count('El escorpión realiza dos ataques con sus pinzas y uno con su aguijón.')).toBe(3);
    expect(count('El otyugh realiza un ataque de mordisco y dos con sus tentáculos.')).toBe(3);
    expect(count('El xorn realiza un ataque de mordisco y tres con sus garras.')).toBe(4);
    expect(
      count('El diablo realiza un ataque de mordisco, dos con su garra y uno con su maza.'),
    ).toBe(4);
    expect(
      count('La tarasca realiza un ataque de mordisco y otros tres ataques con sus garras.'),
    ).toBe(4);
    expect(count('La marilith realiza seis ataques con sus cuchillas y emplea su acción.')).toBe(6);
    expect(
      count('El monstruo realiza un ataque de mordisco y utiliza sus antenas dos veces.'),
    ).toBe(3);
    expect(
      count(
        'El roper realiza dos ataques con tentáculos, usa atraer y hace dos ataques de mordisco.',
      ),
    ).toBe(4);
    expect(count('El cíclope realiza cinco ataques con su maza.')).toBe(5);
  });

  it('counts only the first sentence', () => {
    expect(
      count2('La quimera realiza dos ataques. Puede sustituir un ataque por uno con su aliento.'),
    ).toBe(2);
  });

  it('does not count a use that is no attack', () => {
    expect(
      count2('La quimera embiste una vez y realiza un ataque de mordisco y uno con sus garras.'),
    ).toBe(2);
    expect(count2('El manto realiza la acción de adherirse y una acción de engullir.')).toBe(1);
  });

  it('takes the larger of two ways to attack', () => {
    expect(
      count2(
        'La medusa realiza dos ataques con sus garras y uno con su pelo, o realiza tres con su rayo.',
      ),
    ).toBe(3);
    expect(
      count2('El planetar realiza tres ataques con su espada o emplea su estallido dos veces.'),
    ).toBe(3);
    expect(count2('El ángel realiza dos ataques o utiliza su estallido tres veces.')).toBe(3);
    expect(
      count2('El gigante realiza un ataque con su maza o hace dos ataques con su lanza.'),
    ).toBe(2);
  });

  it('is 1 when the monster has no Multiattack or the sentence names no number', () => {
    expect(attacksPerActionFrom(undefined)).toBe(1);
    expect(attacksPerActionFrom('La hidra realiza un ataque de mordisco por cada cabeza.')).toBe(1);
    expect(attacksPerActionFrom('El enjambre hizo ataques.')).toBe(1);
  });
});
