import { describe, expect, test } from 'vitest';
import type { ClassFeature } from '../../../src/domain/character/ClassFeatures';
import { featuresLeft } from '../../../src/server/combat/featurePlan';
import { type Fighter, type FighterAttack, hitMark } from '../../../src/server/combat/ports';
import { openMap, withEdge } from '../../domain/board/moveFixtures';
import { aria, bodyOf, fight, ok, refused } from './fight';
import { ANA, ARIA, BEN, BRAN, GM, GOB1, GOB2, ORC, SHADE } from './world';

type Own = ClassFeature & { spent: number };
const feature = (
  id: ClassFeature['id'],
  economy: ClassFeature['economy'],
  max: number | null,
  spent = 0,
): Own => ({
  id,
  economy,
  counter: max === null ? null : { id: `${id}-uses`, max, onShortRest: 1 },
  spent,
});
const features = (spent = 0, surges = 0): Own[] => [
  { ...feature('second-wind', 'bonus', 2, spent), healing: '1d10+3' },
  feature('action-surge', 'none', 1, surges),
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
      { characterId: w.token(ARIA).characterId, counterId: 'second-wind-uses', max: 2 },
    ]);
    expect(w.lines().map((line) => bodyOf(line))).toMatchObject([
      { what: 'action', action_id: 'second-wind', who: { token_id: ARIA } },
      { what: 'heal', amount: 9, who: { token_id: ARIA } },
    ]);
    expect(await breathe(w)).toStrictEqual(refused('nothing_left'));
  });

  test('writes the hit points on the token and on the sheet, and only the use when nothing else changes', async () => {
    const w = await hurtFighter();
    const written: unknown[] = [];
    const real = w.combats.apply;
    w.combats.apply = async (input) => {
      written.push(input.tokens, input.sheets);
      return real(input);
    };
    w.roll(6);
    ok(await breathe(w));
    Object.assign(w.row(ARIA), { actionUsed: true, attacksUsed: 1 });
    ok(await surge(w));
    const { characterId } = w.token(ARIA);
    expect(written).toStrictEqual([
      [{ id: ARIA, hpCurrent: 14 }],
      [{ characterId, current: 14, use: { counterId: 'second-wind-uses', max: 2 } }],
      [],
      [{ characterId, use: { counterId: 'action-surge-uses', max: 1 } }],
    ]);
  });

  test('is of nobody whose sheet cannot be read, nor of a creature with no character', async () => {
    const unread = await hurtFighter();
    unread.fighters.fighters.delete(ARIA);
    expect(await breathe(unread)).toStrictEqual(refused('unknown_feature'));
    const creature = await hurtFighter();
    creature.token(ARIA).characterId = null;
    expect(await creature.act(GM, { kind: 'action', action: 'second-wind' })).toStrictEqual(
      refused('unknown_feature'),
    );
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
    expect(w.combats.uses).toMatchObject([{ counterId: 'action-surge-uses', max: 1 }]);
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

describe('a feature of another class', () => {
  async function withFeature(own: Own) {
    const w = await fight();
    w.fighters.fighters.set(ARIA, { ...aria, features: [own] });
    return w;
  }
  const use = (w: World, action: string) => w.act(ANA, { kind: 'action', action });

  test('gives what it says and takes the bonus action, counting its use if it has any', async () => {
    const plain = { dashes: 0, disengaged: false, dodging: false, bonusUsed: true };
    for (const [id, max, gives] of [
      ['bonus-dash', null, { dashes: 1 }],
      ['bonus-disengage', null, { disengaged: true }],
      ['patient-defense', 3, { disengaged: true, dodging: true }],
      ['step-of-the-wind', 3, { disengaged: true, dashes: 1 }],
      ['wild-shape', 2, {}],
    ] as const) {
      const w = await withFeature(feature(id, 'bonus', max));
      ok(await use(w, id));
      expect(w.row(ARIA)).toMatchObject({ ...plain, ...gives, actionUsed: false });
      expect(w.combats.uses.map((one) => one.max)).toStrictEqual(max === null ? [] : [max]);
      expect(w.lines().map((line) => bodyOf(line))).toMatchObject([
        { what: 'action', action_id: id },
      ]);
    }
  });

  test('takes the action when that is what it costs', async () => {
    const w = await withFeature(feature('channel-divinity', 'action', 2));
    ok(await use(w, 'channel-divinity'));
    expect(w.row(ARIA)).toMatchObject({ actionUsed: true, bonusUsed: false });
    expect(await use(w, 'channel-divinity')).toStrictEqual(refused('nothing_left'));
  });

  test('changes no sheet when it counts nothing', async () => {
    const w = await withFeature(feature('bonus-dash', 'bonus', null));
    const real = w.combats.apply;
    const sheets: unknown[] = [];
    w.combats.apply = async (input) => {
      sheets.push(input.sheets);
      return real(input);
    };
    ok(await use(w, 'bonus-dash'));
    expect(sheets).toStrictEqual([[]]);
  });

  test('unleashes innate sorcery, once at a time', async () => {
    const w = await withFeature(feature('innate-sorcery', 'bonus', 2));
    ok(await use(w, 'innate-sorcery'));
    expect(w.token(ARIA).conditions).toStrictEqual(['innate-sorcery']);
    expect(w.lines().map(bodyOf)).toMatchObject([
      { what: 'condition_on', condition_id: 'innate-sorcery', who: { token_id: ARIA } },
    ]);
    w.row(ARIA).bonusUsed = false;
    expect(await use(w, 'innate-sorcery')).toStrictEqual(refused('already_active'));
  });

  test('puts a barbarian in its rage, once, until it falls', async () => {
    const w = await withFeature(feature('rage', 'bonus', 2));
    w.token(ARIA).conditions = ['poisoned'];
    ok(await use(w, 'rage'));
    expect(w.token(ARIA).conditions).toStrictEqual(['poisoned', 'raging']);
    expect(w.lines().map((line) => bodyOf(line))).toMatchObject([
      { what: 'condition_on', condition_id: 'raging', who: { token_id: ARIA } },
    ]);
    expect(w.combats.uses).toHaveLength(1);
    w.row(ARIA).bonusUsed = false;
    expect(await use(w, 'rage')).toStrictEqual(refused('already_active'));
  });
});

describe('reckless attack', () => {
  const axe = { ...(aria.attacks?.[0] as FighterAttack), byStrength: true };
  const bow = { ...(aria.attacks?.[1] as FighterAttack), byStrength: false };
  const barbarian = async () => {
    const w = await fight();
    const own = [feature('reckless-attack', 'none', null)];
    w.fighters.fighters.set(ARIA, { ...aria, attacks: [axe, bow], features: own });
    return w;
  };
  const dare = (w: Awaited<ReturnType<typeof barbarian>>) =>
    w.act(ANA, { kind: 'action', action: 'reckless-attack' });
  const spec = (w: Awaited<ReturnType<typeof barbarian>>, at: number) => w.requests()[at]?.spec;

  test('gives advantage with Strength and to whoever attacks back, and spends nothing', async () => {
    const w = await barbarian();
    ok(await dare(w));
    expect(w.row(ARIA)).toMatchObject({ actionUsed: false, bonusUsed: false, marks: ['reckless'] });
    expect(w.lines().map((line) => bodyOf(line))).toMatchObject([{ action_id: 'reckless-attack' }]);
    w.roll(3, 3, 3);
    ok(await w.swing(ANA, GOB1));
    expect(spec(w, 0)).toBe('2d20kh1+5');
    w.passTo(GOB1);
    const claws = { kind: 'attack', targetId: ARIA, source: { entry: 'Garras' } };
    ok(await w.act(GM, claws, { tokenId: GOB1 }));
    expect(spec(w, 1)).toBe('2d20kh1+4');
  });

  test('needs the action of the turn, which its attack takes', async () => {
    const w = await barbarian();
    ok(await w.act(ANA, { kind: 'action', action: 'dodge' }));
    expect(await dare(w)).toStrictEqual(refused('nothing_left'));
  });

  test('does nothing for an attack that is not made with Strength', async () => {
    const w = await barbarian();
    Object.assign(w.token(ARIA), { x: 1, y: 6 });
    ok(await dare(w));
    w.roll(3);
    ok(await w.swing(ANA, ORC, { weaponId: 'longbow' }));
    expect(spec(w, 0)).toBe('1d20+4');
  });

  test('is chosen once, before the first attack of the turn', async () => {
    const twice = await barbarian();
    ok(await dare(twice));
    expect(await dare(twice)).toStrictEqual(refused('nothing_left'));
    const late = await barbarian();
    late.row(ARIA).attacksMade = 1;
    expect(await dare(late)).toStrictEqual(refused('nothing_left'));
    const surged = await barbarian();
    surged.row(ARIA).surged = true;
    expect(await dare(surged)).toStrictEqual(refused('nothing_left'));
    const stunned = await barbarian();
    stunned.token(ARIA).conditions = ['stunned'];
    expect(await dare(stunned)).toStrictEqual(refused('cannot_act'));
  });
});

describe('laying on hands', () => {
  const hands = (spent: number) => ({
    counter: { id: 'lay-on-hands', max: 15, onShortRest: 0 },
    economy: 'bonus' as const,
    spent,
  });
  const paladin = async (spent = 0) => {
    const w = await fight();
    w.fighters.fighters.set(ARIA, {
      ...aria,
      features: [
        { id: 'lay-on-hands', ...hands(spent) },
        { id: 'cure-poison', cost: 5, ...hands(spent) },
      ],
    });
    Object.assign(w.token(ARIA), { hpCurrent: 20, hpMax: 28 });
    Object.assign(w.token(BRAN), { hpCurrent: 4, hpMax: 12 });
    return w;
  };
  type Paladin = Awaited<ReturnType<typeof paladin>>;
  const lay = (w: Paladin, over: object = {}) =>
    w.act(ANA, { kind: 'action', action: 'lay-on-hands', ...over });
  const cure = (w: Paladin, over: object = {}) =>
    w.act(ANA, { kind: 'action', action: 'cure-poison', ...over });
  const used = (w: Paladin) => w.combats.uses.map(({ uses = 1 }) => uses);

  test('heals the one it touches as much as it lacks, and takes that from the pool', async () => {
    const w = await paladin();
    ok(await lay(w, { targetId: BRAN }));
    expect(w.token(BRAN).hpCurrent).toBe(12);
    expect(w.combats.uses).toStrictEqual([
      { characterId: w.token(ARIA).characterId, counterId: 'lay-on-hands', max: 15, uses: 8 },
    ]);
    expect(w.row(ARIA)).toMatchObject({ bonusUsed: true, actionUsed: false });
    expect(w.requests()).toHaveLength(0);
    expect(w.lines().map((line) => bodyOf(line))).toMatchObject([
      { what: 'action', action_id: 'lay-on-hands', who: { token_id: ARIA } },
      { what: 'heal', amount: 8, who: { token_id: BRAN } },
    ]);
  });

  test('heals its own creature when nobody is named, with a single change of its sheet', async () => {
    const w = await paladin();
    const sheets: unknown[] = [];
    const real = w.combats.apply;
    w.combats.apply = async (input) => {
      sheets.push(...input.sheets);
      return real(input);
    };
    ok(await lay(w));
    expect(w.token(ARIA).hpCurrent).toBe(28);
    expect(sheets).toStrictEqual([
      {
        characterId: w.token(ARIA).characterId,
        current: 28,
        use: { counterId: 'lay-on-hands', max: 15, uses: 8 },
      },
    ]);
  });

  test('gives no more than it is asked, than the target lacks, nor than is left', async () => {
    const asked = await paladin();
    ok(await lay(asked, { targetId: BRAN, amount: 3 }));
    expect([asked.token(BRAN).hpCurrent, ...used(asked)]).toStrictEqual([7, 3]);
    const plenty = await paladin();
    ok(await lay(plenty, { targetId: BRAN, amount: 14 }));
    expect([plenty.token(BRAN).hpCurrent, ...used(plenty)]).toStrictEqual([12, 8]);
    const poor = await paladin(13);
    ok(await lay(poor, { targetId: BRAN, amount: 8 }));
    expect([poor.token(BRAN).hpCurrent, ...used(poor)]).toStrictEqual([6, 2]);
    expect(await lay(await paladin(15))).toStrictEqual(refused('no_uses_left'));
  });

  test('wakes who was dying', async () => {
    const w = await paladin();
    Object.assign(w.token(BRAN), {
      hpCurrent: 0,
      conditions: ['unconscious', 'prone'],
      deathSaves: { successes: 1, failures: 2, stable: false },
    });
    ok(await lay(w, { targetId: BRAN, amount: 1 }));
    expect(w.token(BRAN)).toMatchObject({
      hpCurrent: 1,
      conditions: ['prone'],
      deathSaves: { successes: 0, failures: 0, stable: false },
    });
  });

  test('touches only a living creature beside it, with no wall between, that lacks something', async () => {
    const w = await paladin();
    expect(await lay(w, { targetId: SHADE })).toStrictEqual(refused('target_not_found'));
    w.token(BRAN).x = 1;
    w.token(BRAN).y = 3;
    expect(await lay(w, { targetId: BRAN })).toStrictEqual(refused('out_of_range'));
    Object.assign(w.token(BRAN), { x: 0, y: 1, hpCurrent: 12 });
    expect(await lay(w, { targetId: BRAN })).toStrictEqual(refused('at_full_health'));
    w.token(BRAN).hpCurrent = null;
    expect(await lay(w, { targetId: BRAN })).toStrictEqual(refused('invalid_target'));
    Object.assign(w.token(BRAN), {
      hpCurrent: 0,
      deathSaves: { successes: 0, failures: 3, stable: false },
    });
    expect(await lay(w, { targetId: BRAN })).toStrictEqual(refused('invalid_target'));
    expect(w.combats.uses).toStrictEqual([]);
  });

  test('touches nobody through a wall, nor a copy, and the game master whoever is hidden', async () => {
    const w = await paladin();
    const { map } = w.boards.board;
    w.boards.board.map = {
      ...withEdge(openMap(40, 8), { x: 0, y: 1 }, { x: 1, y: 1 }, { kind: 'wall' }),
      fog: false,
    };
    Object.assign(w.token(BRAN), { x: 0, y: 1 });
    Object.assign(w.token(ARIA), { x: 1, y: 1 });
    expect(await lay(w, { targetId: BRAN })).toStrictEqual(refused('no_line_of_sight'));
    w.boards.board.map = map;
    w.token(BRAN).copyOf = ORC;
    expect(await lay(w, { targetId: BRAN })).toStrictEqual(refused('invalid_target'));
    Object.assign(w.token(SHADE), { x: 0, y: 1, hpCurrent: 3, hpMax: 9 });
    expect(await lay(w, { targetId: SHADE })).toStrictEqual(refused('target_not_found'));
    ok(await w.act(GM, { kind: 'action', action: 'lay-on-hands', targetId: SHADE }));
  });

  test('ends a poisoning for five of its points', async () => {
    const w = await paladin();
    expect(await cure(w, { targetId: SHADE })).toStrictEqual(refused('target_not_found'));
    expect(await cure(w, { targetId: BRAN })).toStrictEqual(refused('not_poisoned'));
    w.token(BRAN).conditions = ['prone', 'poisoned'];
    ok(await cure(w, { targetId: BRAN }));
    expect(w.token(BRAN)).toMatchObject({ conditions: ['prone'], hpCurrent: 4 });
    expect(used(w)).toStrictEqual([5]);
    expect(bodyOf(w.lines().at(-1) as never)).toMatchObject({
      what: 'condition_off',
      condition_id: 'poisoned',
      who: { token_id: BRAN },
    });
    expect(await cure(await paladin(11))).toStrictEqual(refused('no_uses_left'));
  });
});

describe('the strikes of a monk', () => {
  const body = { ...(aria.attacks?.[0] as FighterAttack), id: 'unarmed-strike', name: 'Golpe' };
  const strike = (times: number) => ({ weaponId: 'unarmed-strike', times });
  const monk = async (spent = 0, times = 2) => {
    const w = await fight();
    w.fighters.fighters.set(ARIA, {
      ...aria,
      attacks: [body],
      features: [
        { ...feature('bonus-strike', 'bonus', null), strike: strike(1) },
        { ...feature('flurry-of-blows', 'bonus', 3, spent), strike: strike(times) },
        { ...feature('flurry-strike', 'none', null), strike: strike(times) },
      ],
    });
    return w;
  };
  type Monk = Awaited<ReturnType<typeof monk>>;
  const use = (w: Monk, action: string, targetId: string | undefined = GOB1) =>
    w.act(ANA, { kind: 'action', action, ...(targetId && { targetId }) });

  test('with the bonus action alone, once', async () => {
    const w = await monk();
    w.roll(12, 3);
    expect(await use(w, 'bonus-strike')).toMatchObject({
      ok: true,
      attack: { outcome: 'hit', damage: 6 },
    });
    expect(w.token(GOB1).hpCurrent).toBe(24);
    expect(w.row(ARIA)).toMatchObject({ bonusUsed: true, actionUsed: false, attacksMade: 0 });
    expect(w.row(ARIA).marks).toStrictEqual([hitMark(GOB1), 'melee']);
    expect(w.combats.uses).toStrictEqual([]);
    expect(w.lines().every(({ kind }) => kind === 'combat_roll')).toBe(true);
    expect(await use(w, 'bonus-strike')).toStrictEqual(refused('nothing_left'));
    expect(await use(w, 'flurry-strike')).toStrictEqual(refused('nothing_left'));
  });

  test('in a flurry are two for one point, each at whom it is told', async () => {
    const w = await monk();
    expect(await use(w, 'flurry-strike')).toStrictEqual(refused('nothing_left'));
    w.roll(12, 3, 12, 3);
    ok(await use(w, 'flurry-of-blows'));
    expect(w.combats.uses).toMatchObject([{ counterId: 'flurry-of-blows-uses', max: 3 }]);
    expect(bodyOf(w.lines()[0] as never)).toMatchObject({ action_id: 'flurry-of-blows' });
    Object.assign(w.token(GOB2), { x: 1, y: 2 });
    ok(await use(w, 'flurry-strike', GOB2));
    expect([w.token(GOB1).hpCurrent, w.token(GOB2).hpCurrent]).toStrictEqual([24, 24]);
    expect(await use(w, 'flurry-strike')).toStrictEqual(refused('nothing_left'));
    expect(w.combats.uses).toHaveLength(1);
    ok(await w.act(ANA, { kind: 'action', action: 'dodge' }));
  });

  test('in a flurry of three leave two for later, whether they hit or not', async () => {
    const w = await monk(0, 3);
    w.roll(2, 2, 2);
    ok(await use(w, 'flurry-of-blows'));
    ok(await use(w, 'flurry-strike'));
    ok(await use(w, 'flurry-strike'));
    expect(await use(w, 'flurry-strike')).toStrictEqual(refused('nothing_left'));
  });

  test('leave the mark of the blow too, for one that may add to it', async () => {
    const w = await monk();
    const mine = w.fighters.fighters.get(ARIA) as Fighter;
    const blow = { damage: null, conditionId: 'prone' };
    const tumble = { ...feature('hills-tumble', 'none', 2), blow };
    w.fighters.fighters.set(ARIA, { ...mine, features: [...(mine.features ?? []), tumble] });
    w.roll(12, 3);
    ok(await use(w, 'flurry-of-blows'));
    expect(w.row(ARIA).marks).toStrictEqual([hitMark(GOB1), 'melee', 'flurry']);
  });

  test('are not begun by another mark of the turn', async () => {
    const w = await monk();
    w.row(ARIA).marks = ['sneak-attack'];
    expect(await use(w, 'flurry-strike')).toStrictEqual(refused('nothing_left'));
  });

  test('are shown with how many are left, the one of the bonus action with none to count', async () => {
    const w = await monk(0, 3);
    const own = w.fighters.fighters.get(ARIA)?.features ?? [];
    w.row(ARIA).marks = ['flurry', 'sneak-attack'];
    expect(featuresLeft(own, w.row(ARIA))).toStrictEqual([
      { id: 'bonus-strike', economy: 'bonus', uses: null },
      { id: 'flurry-of-blows', economy: 'bonus', uses: { left: 3, max: 3 } },
      { id: 'flurry-strike', economy: 'none', uses: { left: 2, max: 3 } },
    ]);
  });

  test('need somebody to strike within reach, and a point for the flurry', async () => {
    const w = await monk();
    expect(await w.act(ANA, { kind: 'action', action: 'bonus-strike' })).toStrictEqual(
      refused('target_not_found'),
    );
    expect(await use(w, 'flurry-of-blows', ORC)).toStrictEqual(refused('out_of_range'));
    expect(w.combats.uses).toStrictEqual([]);
    expect(await use(await monk(3), 'flurry-of-blows')).toStrictEqual(refused('no_uses_left'));
  });
});
