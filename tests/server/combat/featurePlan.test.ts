import { describe, expect, test } from 'vitest';
import type { FeatureUses } from '../../../src/domain/character/ClassFeatures';
import { aria, bodyOf, fight, ok, refused } from './fight';
import { ANA, ARIA, BEN, BRAN, GM } from './world';

const features = (spent = 0, surges = 0): (FeatureUses & { spent: number })[] => [
  { id: 'second-wind', max: 2, healing: '1d10+3', spent },
  { id: 'action-surge', max: 1, spent: surges },
];

async function hurtFighter(spent = 0, surges = 0) {
  const w = await fight();
  w.fighters.fighters.set(ARIA, { ...aria, features: features(spent, surges) });
  Object.assign(w.token(ARIA), { hpCurrent: 5, hpMax: 28 });
  return w;
}
type World = Awaited<ReturnType<typeof hurtFighter>>;

const breathe = (w: World) => w.act(ANA, { kind: 'action', action: 'second-wind' });
const surge = (w: World) => w.act(ANA, { kind: 'action', action: 'action-surge' });

describe('second wind', () => {
  test('takes the bonus action, heals what it rolls and counts one use', async () => {
    const w = await hurtFighter();
    w.roll(6);
    ok(await breathe(w));
    expect(w.requests().at(-1)).toMatchObject({
      spec: '1d10+3',
      purpose: 'Tomar aliento',
      visibility: 'public',
    });
    expect(w.token(ARIA).hpCurrent).toBe(14);
    expect(w.row(ARIA)).toMatchObject({ bonusUsed: true, actionUsed: false });
    expect(w.combats.uses).toStrictEqual([
      { characterId: w.token(ARIA).characterId, featureId: 'second-wind', max: 2 },
    ]);
    expect(w.lines().map((line) => bodyOf(line))).toMatchObject([
      { what: 'action', action_id: 'second-wind', who: { token_id: ARIA } },
      { what: 'heal', amount: 9, who: { token_id: ARIA } },
    ]);
    expect(await breathe(w)).toStrictEqual(refused('nothing_left'));
  });

  test('never heals past the maximum, and is not spent with nothing to heal', async () => {
    const w = await hurtFighter();
    w.token(ARIA).hpCurrent = 27;
    w.roll(10);
    ok(await breathe(w));
    expect(w.token(ARIA).hpCurrent).toBe(28);
    expect(bodyOf(w.lines().at(-1) as never)).toMatchObject({ what: 'heal', amount: 1 });
    w.row(ARIA).bonusUsed = false;
    expect(await breathe(w)).toStrictEqual(refused('at_full_health'));
  });

  test('is rolled for the game master alone when the group is not shown who does it', async () => {
    const w = await hurtFighter();
    Object.assign(w.token(ARIA), { side: 'foe', hidden: true });
    w.roll(6);
    ok(await w.act(GM, { kind: 'action', action: 'second-wind' }));
    expect(w.requests().at(-1)).toMatchObject({ visibility: 'gm' });
  });

  test('says why its roll could not be made', async () => {
    const w = await hurtFighter();
    w.dice.failOnRequest(w.dice.requests.length + 1, 'rate_limited');
    expect(await breathe(w)).toStrictEqual(refused('rate_limited'));
    expect(w.combats.uses).toStrictEqual([]);
  });
});

describe('action surge', () => {
  test('gives the action back with its attacks once it is spent, once a turn', async () => {
    const w = await hurtFighter();
    expect(await surge(w)).toStrictEqual(refused('action_left'));
    Object.assign(w.row(ARIA), { actionUsed: true, attacksMade: 1 });
    expect(await surge(w)).toStrictEqual(refused('action_left'));
    w.row(ARIA).attacksMade = 2;
    ok(await surge(w));
    expect(w.row(ARIA)).toMatchObject({ actionUsed: false, attacksMade: 0, bonusUsed: false });
    expect(w.token(ARIA).hpCurrent).toBe(5);
    expect(w.combats.uses).toMatchObject([{ featureId: 'action-surge', max: 1 }]);
    expect(w.lines().map((line) => bodyOf(line))).toMatchObject([{ action_id: 'action-surge' }]);
    expect(w.lines()).toHaveLength(1);
    ok(await w.act(ANA, { kind: 'action', action: 'dodge' }));
    expect(await surge(w)).toStrictEqual(refused('nothing_left'));
  });

  test('is not for who cannot act', async () => {
    const w = await hurtFighter();
    w.token(ARIA).conditions = ['stunned'];
    expect(await surge(w)).toStrictEqual(refused('cannot_act'));
  });
});

describe('who may use a feature', () => {
  test('nobody past its uses', async () => {
    const w = await hurtFighter(2, 1);
    expect(await breathe(w)).toStrictEqual(refused('no_uses_left'));
    w.row(ARIA).actionUsed = true;
    expect(await surge(w)).toStrictEqual(refused('no_uses_left'));
  });

  test('nobody that has it not, nor a creature with no sheet', async () => {
    const w = await fight();
    expect(await breathe(w as World)).toStrictEqual(refused('unknown_feature'));
    w.fighters.fighters.set(ARIA, { ...aria, features: features() });
    w.token(ARIA).characterId = null;
    expect(await breathe(w as World)).toStrictEqual(refused('unknown_feature'));
  });

  test('nobody for the character of someone else, nor out of its turn', async () => {
    const w = await hurtFighter();
    w.fighters.fighters.set(BRAN, { ...aria, features: features() });
    expect(await w.act(BEN, { kind: 'action', action: 'second-wind' })).toStrictEqual(
      refused('not_your_turn'),
    );
    expect(
      await w.act(BEN, { kind: 'action', action: 'second-wind' }, { tokenId: BRAN }),
    ).toStrictEqual(refused('not_your_turn'));
    expect(w.combats.uses).toStrictEqual([]);
  });
});
