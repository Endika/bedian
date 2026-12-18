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

  it('counts the attacks of the Multiattack that the text counts: 153 monsters, none above 4', () => {
    expect(monsters.filter(({ attacksPerAction }) => attacksPerAction > 1)).toHaveLength(153);
    expect(Math.max(...monsters.map(({ attacksPerAction }) => attacksPerAction))).toBe(4);
    expect(monsters.filter(({ attacksPerAction }) => attacksPerAction === 1)).toHaveLength(177);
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
