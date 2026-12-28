import { describe, expect, test } from 'vitest';
import { cellCode } from '../../../src/domain/board/areaCells';
import type { ClassFeature } from '../../../src/domain/character/ClassFeatures';
import { createAiCombat, GM_SEAT } from '../../../src/server/combat/aiCombat';
import { featuresLeft } from '../../../src/server/combat/featurePlan';
import type { Own } from '../../../src/server/combat/featureUse';
import { type CombatantRow, hitMark } from '../../../src/server/combat/ports';
import { openMap, withWall } from '../../domain/board/moveFixtures';
import { aria, bodyOf, fight, goblin, ok, refused } from './fight';
import { ANA, ARIA, BRAN, CAMPAIGN, GM, GOB1, GOB2, ORC, SHADE } from './world';

const own = (feature: Omit<ClassFeature, 'counter'>, spent = 0): Own => ({
  ...feature,
  counter: { id: 'pool', max: 2, onShortRest: 0 },
  spent,
});
const wielding = async (feature: Own) => {
  const w = await fight();
  w.fighters.fighters.set(ARIA, { ...aria, features: [feature] });
  const use = (targetId?: string, user = ANA) =>
    w.act(user, { kind: 'action', action: feature.id, ...(targetId && { targetId }) });
  const told = () => w.lines().map((line) => bodyOf(line));
  return { ...w, use, told };
};
const spentOnce = [{ counterId: 'pool', max: 2 }];

describe('the breath of a dragonborn', () => {
  const breathing = (shape: 'cone' | 'line' = 'line', feet = 15) =>
    wielding(
      own({
        id: `breath-${shape}`,
        economy: 'action',
        breath: { shape, feet, dc: 12, dice: '2d10', damageTypeId: 'fire' },
      }),
    );

  test('burns whoever is on the way, half for one that saves, in place of one attack', async () => {
    const w = await breathing();
    w.token(SHADE).hidden = true;
    w.fighters.fighters.set(GOB2, {
      ...goblin,
      defences: { immunities: ['fire'], resistances: [], vulnerabilities: [] },
    });
    w.roll(9, 12, 11, 11);
    expect(await w.use(GOB1)).toStrictEqual({ ok: true, round: 1, position: 1 });
    expect(w.requests().map(({ spec }) => spec)).toStrictEqual([
      '2d10',
      '1d20+0',
      '1d20+0',
      '1d20+0',
    ]);
    const lost = [GOB1, GOB2, SHADE].map((id) => 30 - Number(w.token(id).hpCurrent));
    expect(lost[1]).toBe(0);
    expect(lost[0]).toBe(Math.floor((lost[2] as number) / 2));
    expect(lost[0]).toBeGreaterThan(0);
    expect([w.token(ARIA).hpCurrent, w.token(ORC).hpCurrent]).toStrictEqual([10, 30]);
    expect(w.row(ARIA)).toMatchObject({ actionUsed: true, attacksMade: 1 });
    expect(w.combats.uses).toMatchObject(spentOnce);
    expect(w.told()[0]).toMatchObject({ what: 'action', action_id: 'breath-line' });
    expect(w.lines().find(({ kind }) => kind === 'combat_area')?.body).toMatchObject({
      shape: 'line',
      damage_type_id: 'fire',
    });
    expect(w.told().find(({ what }) => what === 'save')).toMatchObject({ label: 'Aliento' });
    w.roll(15, 4);
    ok(await w.swing(ANA, GOB1));
    expect(await w.use(GOB1)).toStrictEqual(refused('nothing_left'));
  });

  test('burns friends too, and one that dodges saves better', async () => {
    const w = await breathing('cone');
    Object.assign(w.token(BRAN), { x: 3, y: 2, hpCurrent: 30, hpMax: 30 });
    w.row(BRAN).dodging = true;
    w.roll(9, 2, 2, 2, 2);
    ok(await w.use(GOB2));
    expect(w.token(BRAN).hpCurrent).toBeLessThan(30);
    expect(w.requests().filter(({ spec }) => spec === '2d20kh1+0')).toHaveLength(1);
  });

  test('does not cross a wall nor hurt a copy or the fallen', async () => {
    const w = await breathing();
    w.token(GOB2).copyOf = ORC;
    w.token(SHADE).hpCurrent = 0;
    w.roll(9, 2);
    ok(await w.use(GOB1));
    expect(w.requests()).toHaveLength(2);
    const walled = await breathing();
    walled.boards.board.map = {
      ...withWall(openMap(40, 8), { x: 2, y: 1 }, { x: 3, y: 1 }),
      fog: false,
    };
    expect(await walled.use(GOB2)).toStrictEqual(refused('no_line_of_sight'));
    walled.roll(9, 2);
    ok(await walled.use(GOB1));
    expect(walled.requests()).toHaveLength(2);
    const drawn = walled.combats.events.find(({ kind }) => kind === 'combat_area');
    expect(drawn?.body.cells).not.toContain(cellCode({ x: 3, y: 1 }));
  });

  test('needs somebody else it can aim at, up and near enough', async () => {
    const w = await breathing();
    expect(await w.use()).toStrictEqual(refused('target_not_found'));
    expect(await w.use(ARIA)).toStrictEqual(refused('invalid_target'));
    expect(await w.use(ORC)).toStrictEqual(refused('out_of_range'));
    w.token(GOB2).hidden = true;
    expect(await w.use(GOB2)).toStrictEqual(refused('target_not_found'));
    w.token(GOB1).hpCurrent = 0;
    expect(await w.use(GOB1)).toStrictEqual(refused('invalid_target'));
    expect(w.combats.uses).toStrictEqual([]);
    w.roll(9, 2, 2);
    ok(await w.use(GOB2, GM));
  });

  test('reaches a diagonal as far as the board says, and names the wall in between', async () => {
    const w = await breathing('cone');
    Object.assign(w.token(ARIA), { x: 1, y: 1 });
    Object.assign(w.token(GOB1), { x: 4, y: 4 });
    const open = openMap(40, 8);
    const walled = Array.from({ length: 8 }, (_, y) => y).reduce(
      (map, y) => withWall(map, { x: 2, y }, { x: 3, y }),
      open,
    );
    w.boards.board.map = { ...walled, fog: false };
    expect(await w.use(GOB1)).toStrictEqual(refused('no_line_of_sight'));
    w.boards.board.map = { ...open, fog: false };
    w.roll(9, 2, 2, 2, 2);
    ok(await w.use(GOB1));
    expect(w.token(GOB1).hpCurrent).toBeLessThan(30);
  });

  test('goes to the near side of a big creature', async () => {
    const w = await breathing('line', 5);
    w.boards.board.map = { ...openMap(40, 8), fog: false };
    Object.assign(w.token(ARIA), { x: 10, y: 4 });
    Object.assign(w.token(GOB1), { x: 7, y: 5, size: 3 });
    w.roll(9, 2, 2, 2, 2);
    ok(await w.use(GOB1));
    expect(w.token(GOB1).hpCurrent).toBeLessThan(30);
  });

  test('is not breathed when the dice cannot be rolled', async () => {
    const w = await breathing();
    w.dice.failNext('unavailable');
    expect(await w.use(GOB1)).toStrictEqual(refused('unavailable'));
    expect(w.combats.uses).toStrictEqual([]);
  });
});

describe('what a goliath adds to a blow', () => {
  const burn = own({
    id: 'fires-burn',
    economy: 'none',
    blow: { damage: { dice: '1d10', damageTypeId: 'fire' }, conditionId: null },
  });
  const tumble = own({
    id: 'hills-tumble',
    economy: 'none',
    blow: { damage: null, conditionId: 'prone' },
  });

  test('is damage to whoever took the last one, once for each blow and with no action', async () => {
    const w = await wielding(burn);
    expect(await w.use()).toStrictEqual(refused('nothing_left'));
    w.roll(15, 4);
    ok(await w.swing(ANA, GOB1));
    const left = Number(w.token(GOB1).hpCurrent);
    w.roll(6);
    expect(await w.use()).toStrictEqual({ ok: true, round: 1, position: 1 });
    const lost = left - Number(w.token(GOB1).hpCurrent);
    expect(lost).toBeGreaterThan(0);
    expect(w.requests().at(-1)).toMatchObject({
      spec: '1d10',
      purpose: 'Daño de Aria',
      visibility: 'public',
    });
    expect(w.told().slice(-2)).toMatchObject([
      { what: 'action', action_id: 'fires-burn' },
      { what: 'damage', amount: lost, damage_type_id: 'fire', who: { token_id: GOB1 } },
    ]);
    expect(w.combats.uses).toMatchObject(spentOnce);
    expect(w.row(ARIA)).toMatchObject({ attacksMade: 1, bonusUsed: false });
    expect(await w.use()).toStrictEqual(refused('nothing_left'));
    Object.assign(w.token(GOB2), { x: 1, y: 2 });
    w.roll(15, 4);
    ok(await w.swing(ANA, GOB2));
    w.roll(6);
    ok(await w.use());
    expect(w.token(GOB2).hpCurrent).toBeLessThan(30 - 4);
  });

  test('knocks down with no dice, and says it only of one that was on its feet', async () => {
    const w = await wielding(tumble);
    w.token(GOB1).conditions = ['poisoned'];
    w.roll(15, 4, 15, 4);
    ok(await w.swing(ANA, GOB1));
    const asked = w.requests().length;
    ok(await w.use());
    expect(w.requests()).toHaveLength(asked);
    expect(w.token(GOB1).conditions).toStrictEqual(['poisoned', 'prone']);
    expect(w.told().at(-1)).toMatchObject({ what: 'condition_on', condition_id: 'prone' });
    ok(await w.swing(ANA, GOB1));
    ok(await w.use());
    expect(w.token(GOB1).conditions).toStrictEqual(['poisoned', 'prone']);
    expect(w.told().at(-1)).toMatchObject({ what: 'action', action_id: 'hills-tumble' });
  });

  test('goes by the defences of who takes it, and may be what fells it', async () => {
    const w = await wielding(burn);
    w.fighters.fighters.set(GOB1, {
      ...goblin,
      defences: { immunities: ['fire'], resistances: [], vulnerabilities: [] },
    });
    w.roll(15, 4, 6);
    ok(await w.swing(ANA, GOB1));
    const left = w.token(GOB1).hpCurrent;
    ok(await w.use());
    expect(w.token(GOB1).hpCurrent).toBe(left);
    const last = await wielding(burn);
    last.roll(15, 4, 6);
    ok(await last.swing(ANA, GOB1));
    last.token(GOB1).hpCurrent = 1;
    ok(await last.use());
    expect(last.token(GOB1).hpCurrent).toBe(0);
    expect(last.told().at(-1)).toMatchObject({ what: 'down' });
  });

  test('takes the hit points of the sheet too, when it is a character', async () => {
    const w = await wielding(burn);
    const written: unknown[] = [];
    const real = w.combats.apply;
    w.combats.apply = async (input) => {
      written.push(input.sheets);
      return real(input);
    };
    w.fighters.fighters.set(BRAN, { ...goblin, armorClass: 5 });
    Object.assign(w.token(BRAN), { hpCurrent: 40, hpMax: 40 });
    w.roll(15, 4, 6);
    ok(await w.swing(ANA, BRAN));
    ok(await w.use());
    expect(written.at(-1)).toMatchObject([
      { characterId: 'ch-bran', current: w.token(BRAN).hpCurrent },
      { characterId: 'ch-aria', use: { counterId: 'pool' } },
    ]);
  });

  test('is nothing after a miss, on one that is down or gone, or when the dice cannot be rolled', async () => {
    const w = await wielding(burn);
    w.roll(2);
    ok(await w.swing(ANA, GOB1));
    expect(await w.use()).toStrictEqual(refused('nothing_left'));
    w.roll(15, 4);
    ok(await w.swing(ANA, GOB1));
    w.dice.failNext('unavailable');
    expect(await w.use()).toStrictEqual(refused('unavailable'));
    w.token(GOB1).hpCurrent = 0;
    expect(await w.use()).toStrictEqual(refused('invalid_target'));
    w.boards.board.tokens = w.boards.board.tokens.filter(({ id }) => id !== GOB1);
    expect(await w.use()).toStrictEqual(refused('invalid_target'));
    expect(w.combats.uses).toStrictEqual([]);
  });

  test('is told to the game master alone when the group does not see who does it', async () => {
    const w = await wielding(burn);
    w.roll(15, 4, 6);
    ok(await w.swing(ANA, GOB1));
    Object.assign(w.token(ARIA), { hidden: true, side: 'foe' });
    ok(await w.use(undefined, GM));
    expect(w.requests().at(-1)).toMatchObject({ purpose: 'Daño', visibility: 'gm' });
  });

  test('leaves a mark of the blow for whoever may add to it', async () => {
    const large = own({ id: 'large-form', economy: 'bonus' });
    const marksAfter = async (feature: Own) => {
      const w = await wielding(feature);
      w.fighters.fighters.set(ARIA, { ...aria, features: [large, feature] });
      w.roll(15, 4);
      ok(await w.swing(ANA, GOB1));
      return w.row(ARIA).marks;
    };
    expect(await marksAfter(burn)).toStrictEqual([hitMark(GOB1), 'melee']);
  });

  test('is offered only after a blow', () => {
    const row = (marks: CombatantRow['marks']) => ({ marks }) as CombatantRow;
    const offered = (marks: CombatantRow['marks']) => featuresLeft([burn], row(marks)).length;
    expect(offered([])).toBe(0);
    expect(offered(['sneak-attack', 'reckless'])).toBe(0);
    expect(offered([hitMark(GOB1)])).toBe(1);
    expect(offered([hitMark(GOB1), 'added-blow'])).toBe(0);
    expect(offered([hitMark(GOB1), 'added-blow', hitMark(GOB1)])).toBe(1);
  });
});

describe('the rush of an orc', () => {
  const rush = own({ id: 'adrenaline-rush', economy: 'bonus', temporaryHitPoints: 3 });
  const written = async (temporaryHitPoints?: number) => {
    const w = await wielding(rush);
    w.fighters.fighters.set(ARIA, {
      ...aria,
      features: [rush],
      ...(temporaryHitPoints !== undefined && { temporaryHitPoints }),
    });
    const sheets: unknown[] = [];
    const real = w.combats.apply;
    w.combats.apply = async (input) => {
      sheets.push(...input.sheets);
      return real(input);
    };
    ok(await w.use());
    expect(w.row(ARIA)).toMatchObject({ bonusUsed: true, dashes: 1 });
    return sheets;
  };
  const use = { counterId: 'pool', max: 2 };

  test('dashes and gives temporary hit points, unless it has as many', async () => {
    const gains = [{ characterId: 'ch-aria', temporary: 3, use }];
    expect(await written(0)).toStrictEqual(gains);
    expect(await written(2)).toStrictEqual(gains);
    expect(await written(3)).toStrictEqual([{ characterId: 'ch-aria', use }]);
  });
});

describe('an orc that would drop', () => {
  const enduring = async () => {
    const w = await fight();
    w.fighters.fighters.set(ARIA, { ...aria, armorClass: 5, endures: true });
    w.passTo(GOB1);
    return { ...w, told: () => w.lines().map((line) => bodyOf(line)) };
  };
  const claw = { kind: 'attack', targetId: ARIA, source: { entry: 'Garras' } };

  test('endures an attack, and the group is told', async () => {
    const w = await enduring();
    w.token(ARIA).hpCurrent = 3;
    w.roll(15, 6);
    expect(await w.act(GM, claw, { tokenId: GOB1 })).not.toHaveProperty('attack.fell');
    expect(w.token(ARIA)).toMatchObject({ hpCurrent: 1, conditions: [] });
    expect(w.combats.uses).toStrictEqual([
      { characterId: 'ch-aria', counterId: 'relentless-endurance', max: 1 },
    ]);
    expect(w.told().at(-1)).toMatchObject({
      what: 'action',
      action_id: 'relentless-endurance',
      who: { token_id: ARIA },
    });
  });

  test('endures the damage that the game master gives it', async () => {
    const w = await enduring();
    w.token(ARIA).hpCurrent = 3;
    const damage = { kind: 'damage', tokenId: ARIA, amount: 5, damageTypeId: null } as const;
    const key = 'f0000000-0000-4000-8000-0000000000e9';
    expect(await createAiCombat(w.aiDeps, GM_SEAT).effect(CAMPAIGN, key, damage)).toMatchObject({
      ok: true,
      result: { hitPoints: 1 },
    });
  });
});
