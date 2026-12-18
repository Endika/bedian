import { describe, expect, it } from 'vitest';
import monsters1 from '../../../src/content/srd-5.2/monsters-1.json';
import monsters2 from '../../../src/content/srd-5.2/monsters-2.json';
import monsters3 from '../../../src/content/srd-5.2/monsters-3.json';
import monsters4 from '../../../src/content/srd-5.2/monsters-4.json';
import type { Monster, MonsterEntry } from '../../../src/domain/rules/RuleProfile';

const monsters = [...monsters1, ...monsters2, ...monsters3, ...monsters4] as unknown as Monster[];

const entriesOf = (monster: Monster): { place: string; entry: MonsterEntry }[] =>
  [
    ...monster.traits,
    ...monster.actions,
    ...monster.bonusActions,
    ...monster.reactions,
    ...(monster.legendaryActions?.actions ?? []),
  ].map((entry) => ({ place: `${monster.id}/${entry.name}`, entry }));

const entries = monsters.flatMap(entriesOf);

describe('the attacks and saving throws of the shipped monsters', () => {
  const rollsAnAttack = entries.filter(({ entry }) =>
    entry.description.startsWith('Tirada de ataque'),
  );
  const asksForASave = entries.filter(({ entry }) =>
    entry.description.startsWith('Tirada de salvación'),
  );

  it('reads every entry that rolls an attack', () => {
    expect(monsters).toHaveLength(330);
    expect(rollsAnAttack).toHaveLength(423);
    expect(rollsAnAttack.filter(({ entry }) => entry.attack === null)).toEqual([]);
    expect(entries.filter(({ entry }) => entry.attack !== null)).toHaveLength(423);
  });

  it('reads the damage of 401 attacks as dice and of 21 as a fixed amount', () => {
    const withDamage = rollsAnAttack.flatMap(({ entry }) => entry.attack?.damage[0] ?? []);
    expect(withDamage.filter(({ dice }) => dice.includes('d'))).toHaveLength(401);
    expect(withDamage.filter(({ dice }) => /^\d+$/.test(dice))).toHaveLength(21);
  });

  it('leaves without damage only the attack of the roper, which grabs', () => {
    expect(
      rollsAnAttack
        .filter(({ entry }) => entry.attack?.damage.length === 0)
        .map(({ place }) => place),
    ).toEqual(['roper/Tentáculo']);
  });

  it('reads every entry that asks for a saving throw', () => {
    expect(asksForASave).toHaveLength(163);
    expect(asksForASave.filter(({ entry }) => entry.save === null)).toEqual([]);
    expect(entries.filter(({ entry }) => entry.save !== null)).toHaveLength(163);
  });

  it('reads damage on a failure in 105 saves and half on a success in 68', () => {
    const saves = asksForASave.flatMap(({ entry }) => entry.save ?? []);
    expect(saves.filter(({ damage }) => damage.length > 0)).toHaveLength(105);
    expect(saves.filter(({ halfOnSuccess }) => halfOnSuccess)).toHaveLength(68);
  });

  it('gives every Multiattack its count: 171 name two or more attacks, 6 name only one', () => {
    const multiattacks = monsters.flatMap((monster) => {
      const action = monster.actions.find(({ name }) => name === 'Ataque múltiple');
      return action === undefined ? [] : [{ monster, action }];
    });
    const count = (n: number) =>
      multiattacks.filter(({ monster }) => monster.attacksPerAction === n).length;
    expect(multiattacks).toHaveLength(177);
    expect([1, 2, 3, 4, 5, 6].map(count)).toEqual([6, 108, 57, 5, 0, 1]);
    expect(
      monsters.filter(
        ({ attacksPerAction, actions }) =>
          attacksPerAction !== 1 && !actions.some(({ name }) => name === 'Ataque múltiple'),
      ),
    ).toEqual([]);
  });

  it('lists the Multiattacks that still count as one attack, with their text', () => {
    expect(
      monsters
        .filter(
          ({ attacksPerAction, actions }) =>
            attacksPerAction === 1 && actions.some(({ name }) => name === 'Ataque múltiple'),
        )
        .sort((a, b) => a.id.localeCompare(b.id, 'en'))
        .map(({ id, actions }) => [
          id,
          actions.find(({ name }) => name === 'Ataque múltiple')?.description,
        ]),
    ).toEqual([
      ['behir', 'El behir realiza un ataque de mordisco y emplea su acción de constreñir.'],
      [
        'dryad',
        'La dríade realiza un ataque con su latigazo de enredadera o su estallido de espinas y puede utilizar su lanzamiento de conjuros para lanzar hechizar monstruo.',
      ],
      [
        'giant-constrictor-snake',
        'La serpiente realiza un ataque de mordisco y emplea su acción de constreñir.',
      ],
      ['hydra', 'La hidra realiza un ataque de mordisco por cada cabeza que tenga.'],
      [
        'mummy-lord',
        'La momia realiza un ataque con su puño putrefacto o de canalizar energía negativa y utiliza su mirada espantosa.',
      ],
      [
        'succubus',
        'El súcubo realiza un ataque con su toque infernal y emplea su beso debilitador o su acción de hechizar.',
      ],
    ]);
  });

  it('reads known stat blocks exactly', () => {
    const find = (id: string) => monsters.find((monster) => monster.id === id) as Monster;
    expect(find('adult-red-dragon').attacksPerAction).toBe(3);
    expect(find('adult-red-dragon').actions[1]?.attack).toEqual({
      range: 'melee',
      bonus: 14,
      reachMetres: 3,
      normalMetres: null,
      longMetres: null,
      damage: [
        { dice: '1d10+8', damageTypeId: 'slashing' },
        { dice: '2d4', damageTypeId: 'fire' },
      ],
    });
    expect(find('adult-red-dragon').actions[2]?.save).toEqual({
      abilityId: 'dex',
      dc: 21,
      damage: [{ dice: '17d6', damageTypeId: 'fire' }],
      halfOnSuccess: true,
    });
    expect(find('half-dragon').actions.find(({ save }) => save !== null)?.save?.damage).toEqual([]);
  });
});
