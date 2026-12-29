import { describe, expect, test } from 'vitest';
import { webCryptoSha256 } from '../../../src/application/dice/verifyCommitment';
import { cellOfCode } from '../../../src/domain/board/areaCells';
import type { GridMap } from '../../../src/domain/board/GridMap';
import type { HealingFeatureId } from '../../../src/domain/character/ClassFeatures';
import type { DirectSpell } from '../../../src/domain/character/DirectSpell';
import { createAiCombat, GM_SEAT } from '../../../src/server/combat/aiCombat';
import type { EffectRequest } from '../../../src/server/combat/effectPlan';
import type { CombatEvent, Fighter } from '../../../src/server/combat/ports';
import { uuidFromKey } from '../../../src/server/combat/uuidFromKey';
import { openMap, withWall } from '../../domain/board/moveFixtures';
import { ARIA, BRAN, CAMPAIGN, GM, GOB1, GOB2, KEY, ORC, SHADE, world } from './world';

const EFFECT = 'f0000000-0000-4000-8000-0000000000e1';

const damage = (tokenId: string, amount: number, damageTypeId: string | null = null) =>
  ({ kind: 'damage', tokenId, amount, damageTypeId }) satisfies EffectRequest;

type Written = { tokens: readonly unknown[]; sheets: readonly unknown[] };

/** What the store was asked to write, outside a combat or in one. */
function spy(w: ReturnType<typeof world>) {
  const written: Written[] = [];
  const outside = w.combats.applyOutside;
  const inside = w.combats.apply;
  w.combats.applyOutside = async (input) => {
    written.push(input);
    return outside(input);
  };
  w.combats.apply = async (input) => {
    written.push(input);
    return inside(input);
  };
  return written;
}

const bodies = (events: CombatEvent[]) => events.map(({ body }) => body);
const whats = (events: CombatEvent[]) => events.map(({ body }) => body.what);

describe('damage outside a combat', () => {
  test('takes hit points from a creature and writes the line as the AI, once', async () => {
    const w = world();
    const reply = await w.ai.effect(CAMPAIGN, EFFECT, damage(GOB1, 3, 'fire'));
    expect(reply).toStrictEqual({ ok: true, result: { damage: 3, hitPoints: 4 } });
    expect(w.token(GOB1).hpCurrent).toBe(4);
    expect(w.boards.board.version).toBe(8);
    expect(
      w.combats.events.map(({ actor, kind, visibility }) => [actor, kind, visibility]),
    ).toStrictEqual([[{ kind: 'ai_gm' }, 'combat_effect', 'all']]);
    expect(bodies(w.combats.events)[0]).toMatchObject({
      what: 'damage',
      amount: 3,
      damage_type_id: 'fire',
      who: { token_id: GOB1, name: 'Goblin' },
    });
  });

  test('leaves the type of the damage out of the line when none is given', async () => {
    const w = world();
    await w.ai.effect(CAMPAIGN, EFFECT, damage(GOB1, 3));
    expect(bodies(w.combats.events)[0]).not.toHaveProperty('damage_type_id');
  });

  test('refuses a type that is not a plain word, and writes nothing', async () => {
    const w = world();
    expect(await w.ai.effect(CAMPAIGN, EFFECT, damage(GOB1, 3, 'Fire!'))).toStrictEqual({
      ok: false,
      error: 'invalid_damage_type',
    });
    expect(w.combats.events).toStrictEqual([]);
    expect(w.token(GOB1).hpCurrent).toBe(7);
  });

  test('says a creature that falls has fallen, and one hit hard enough is dead', async () => {
    const w = world();
    expect(await w.ai.effect(CAMPAIGN, EFFECT, damage(GOB1, 8))).toStrictEqual({
      ok: true,
      result: { damage: 8, hitPoints: 0, fell: 'down' },
    });
    expect(whats(w.combats.events.filter(({ visibility }) => visibility === 'all'))).toStrictEqual([
      'damage',
      'down',
    ]);
    const dead = await w.ai.effect(CAMPAIGN, `${EFFECT}2`, damage(GOB2, 40));
    expect(dead).toStrictEqual({ ok: true, result: { damage: 40, hitPoints: 0, fell: 'dead' } });
  });

  test('puts a character that drops to 0 to dying and unconscious, on the token and on the sheet', async () => {
    const w = world();
    const reply = await w.ai.effect(CAMPAIGN, EFFECT, damage(ARIA, 12));
    expect(reply).toStrictEqual({ ok: true, result: { damage: 12, hitPoints: 0, fell: 'dying' } });
    expect(w.token(ARIA).conditions).toStrictEqual(['unconscious']);
    expect(w.token(ARIA).deathSaves).toStrictEqual({ successes: 0, failures: 0, stable: false });
    expect(whats(w.combats.events.filter(({ visibility }) => visibility === 'all'))).toStrictEqual([
      'damage',
      'dying',
      'condition_on',
    ]);
  });

  test('spends the temporary hit points of a sheet first', async () => {
    const w = world();
    w.fighters.fighters.set(ARIA, {
      initiativeModifier: 0,
      attacksPerAction: 1,
      temporaryHitPoints: 4,
    });
    expect(await w.ai.effect(CAMPAIGN, EFFECT, damage(ARIA, 3))).toStrictEqual({
      ok: true,
      result: { damage: 3, hitPoints: 10 },
    });
    expect(w.combats.temporaries.get('ch-aria')).toBe(1);
  });

  test('refuses what cannot be hurt: no such token, a copy, a creature that counts no hit points, one that is dead', async () => {
    const w = world();
    const error = async (id: string) =>
      (await w.ai.effect(CAMPAIGN, `${EFFECT}${id}`, damage(id, 1))) as { error?: string };
    expect(await error('a0000000-0000-4000-8000-0000000000aa')).toMatchObject({
      error: 'token_not_found',
    });
    w.token(GOB1).copyOf = GOB2;
    expect(await error(GOB1)).toMatchObject({ error: 'invalid_target' });
    w.token(GOB2).hpCurrent = null;
    expect(await error(GOB2)).toMatchObject({ error: 'no_hit_points' });
    w.token(ORC).hpMax = null;
    expect(await error(ORC)).toMatchObject({ error: 'no_hit_points' });
    Object.assign(w.token(BRAN), {
      hpCurrent: 0,
      deathSaves: { successes: 0, failures: 3, stable: false },
    });
    expect(await error(BRAN)).toMatchObject({ error: 'already_dead' });
    expect(w.combats.events).toStrictEqual([]);
  });
});

describe('healing', () => {
  test('gives hit points back up to the maximum and says only what was gained', async () => {
    const w = world();
    w.token(GOB1).hpCurrent = 4;
    expect(
      await w.ai.effect(CAMPAIGN, EFFECT, { kind: 'heal', tokenId: GOB1, amount: 10 }),
    ).toStrictEqual({
      ok: true,
      result: { hitPoints: 7 },
    });
    expect(bodies(w.combats.events)[0]).toMatchObject({ what: 'heal', amount: 3 });
    expect(w.token(GOB1).hpCurrent).toBe(7);
  });

  test('refuses to heal what is whole or dead', async () => {
    const w = world();
    const heal = (tokenId: string) =>
      w.ai.effect(CAMPAIGN, `${EFFECT}${tokenId}`, { kind: 'heal', tokenId, amount: 5 });
    expect(await heal(GOB1)).toStrictEqual({ ok: false, error: 'at_full_health' });
    Object.assign(w.token(BRAN), {
      hpCurrent: 0,
      deathSaves: { successes: 0, failures: 3, stable: false },
    });
    expect(await heal(BRAN)).toStrictEqual({ ok: false, error: 'already_dead' });
  });

  test('brings a dying character round: on its feet, clean of death saves and no longer unconscious, on the sheet too', async () => {
    const w = world();
    Object.assign(w.token(ARIA), {
      hpCurrent: 0,
      conditions: ['prone', 'unconscious'],
      deathSaves: { successes: 1, failures: 2, stable: false },
    });
    expect(
      await w.ai.effect(CAMPAIGN, EFFECT, { kind: 'heal', tokenId: ARIA, amount: 4 }),
    ).toStrictEqual({
      ok: true,
      result: { hitPoints: 4 },
    });
    expect(w.token(ARIA)).toMatchObject({
      hpCurrent: 4,
      conditions: ['prone'],
      deathSaves: { successes: 0, failures: 0, stable: false },
    });
  });

  test('gets a fallen creature that is no character on its feet without touching death saves', async () => {
    const w = world();
    w.token(GOB1).hpCurrent = 0;
    const reply = await w.ai.effect(CAMPAIGN, EFFECT, { kind: 'heal', tokenId: GOB1, amount: 2 });
    expect(reply).toStrictEqual({ ok: true, result: { hitPoints: 2 } });
    expect(w.token(GOB1).deathSaves).toStrictEqual({ successes: 0, failures: 0, stable: false });
  });
});

describe('a spell that heals, with no combat on', () => {
  const word: DirectSpell = {
    id: 'mass-healing-word',
    name: 'Palabra de curación en masa',
    economy: 'bonus',
    effect: { kind: 'heal', rangeFeet: 60, dice: { count: 2, die: 4 } },
    dice: '2d4',
    targets: 3,
    attackBonus: 6,
    saveDc: 14,
    modifier: 3,
    line: { of: 'spell', what: 'Palabra de curación en masa', amount: 3 },
    slot: { key: '3', was: 1 },
  };
  const casting = () => {
    const w = world();
    w.spells.known.set(word.id, word);
    Object.assign(w.token(BRAN), { hpCurrent: 2, x: 7, y: 7 });
    const cast = (targetIds: string[], over: object = {}) =>
      w.ai.effect(CAMPAIGN, EFFECT, {
        kind: 'cast',
        tokenId: ARIA,
        spellId: word.id,
        targetIds,
        ...over,
      });
    return { ...w, cast };
  };
  const no = (error: string) => ({ ok: false, error });

  test('is rolled with the numbers of its caster and spends its slot in the same step', async () => {
    const w = casting();
    w.token(ARIA).hpCurrent = 9;
    w.dice.naturals.push(5);
    const written = spy(w);
    const reply = await w.cast([BRAN, ARIA, BRAN], { level: 3 });
    expect(reply).toStrictEqual({
      ok: true,
      result: {
        cast: JSON.stringify({
          spellId: word.id,
          heals: [
            { tokenId: ARIA, amount: 1, hitPoints: 10 },
            { tokenId: BRAN, amount: 8, hitPoints: 10 },
          ],
        }),
      },
    });
    expect(w.dice.requests[0]).toMatchObject({ spec: '2d4+3', purpose: word.name });
    expect(w.spells.asked).toStrictEqual([
      { campaignId: CAMPAIGN, characterId: 'ch-aria', spellId: word.id, level: 3 },
    ]);
    expect(written).toMatchObject([
      {
        sheets: [
          { characterId: 'ch-aria', current: 10 },
          { characterId: 'ch-bran', current: 10 },
          { characterId: 'ch-aria', slot: { key: '3', was: 1 } },
        ],
      },
    ]);
    expect(whats(w.combats.events)).toStrictEqual([word.name, 'heal', 'heal']);
    expect(await w.cast([BRAN])).toStrictEqual({ ok: true, result: {}, replayed: true });
  });

  test('is for creatures that can be healed, no more than it reaches and each on the board', async () => {
    const w = casting();
    expect(await w.cast([])).toStrictEqual(no('invalid_request'));
    expect(await w.cast([ARIA, BRAN, GOB1, GOB2])).toStrictEqual(no('invalid_request'));
    expect(await w.cast([BRAN, KEY])).toStrictEqual(no('target_not_found'));
    expect(await w.cast([ARIA])).toStrictEqual(no('at_full_health'));
    w.token(GOB1).copyOf = GOB2;
    expect(await w.cast([BRAN, GOB1])).toStrictEqual(no('invalid_target'));
  });

  test('is cast by a character on its feet that has it ready', async () => {
    const w = casting();
    expect(await w.cast([BRAN], { spellId: 'wish' })).toStrictEqual(no('spell_not_ready'));
    expect(await w.cast([BRAN], { tokenId: GOB1 })).toStrictEqual(no('spell_not_ready'));
    w.token(ARIA).hpCurrent = 0;
    expect(await w.cast([BRAN])).toStrictEqual(no('cannot_act'));
  });

  test('harms nobody', async () => {
    const w = casting();
    const effect = {
      kind: 'sure',
      rangeFeet: 120,
      dice: { count: 1, die: 4 },
      damageTypeId: 'force',
    } as const;
    w.spells.known.set('magic-missile', { ...word, id: 'magic-missile', effect });
    expect(await w.cast([GOB1], { spellId: 'magic-missile' })).toStrictEqual(no('invalid_request'));
    expect(w.token(GOB1).hpCurrent).toBe(7);
  });
});

describe('conditions', () => {
  const condition = (tokenId: string, conditionId: string, on: boolean) =>
    ({ kind: 'condition', tokenId, conditionId, on }) satisfies EffectRequest;

  test('puts one on and takes it off, keeping the order of the profile', async () => {
    const w = world();
    w.token(GOB1).conditions = ['prone'];
    expect(await w.ai.effect(CAMPAIGN, EFFECT, condition(GOB1, 'blinded', true))).toStrictEqual({
      ok: true,
      result: { conditionId: 'blinded', on: true },
    });
    expect(w.token(GOB1).conditions).toStrictEqual(['blinded', 'prone']);
    expect(bodies(w.combats.events)[0]).toMatchObject({
      what: 'condition_on',
      condition_id: 'blinded',
    });
    await w.ai.effect(CAMPAIGN, `${EFFECT}2`, condition(GOB1, 'prone', false));
    expect(w.token(GOB1).conditions).toStrictEqual(['blinded']);
    expect(whats(w.combats.events).at(-1)).toBe('condition_off');
  });

  test('refuses one the profile does not have, exhaustion among them, and one that is as asked', async () => {
    const w = world();
    expect(await w.ai.effect(CAMPAIGN, EFFECT, condition(GOB1, 'exhaustion', true))).toStrictEqual({
      ok: false,
      error: 'unknown_condition',
    });
    expect(await w.ai.effect(CAMPAIGN, EFFECT, condition(GOB1, 'prone', false))).toStrictEqual({
      ok: false,
      error: 'no_change',
    });
    w.token(GOB1).conditions = ['prone'];
    expect(await w.ai.effect(CAMPAIGN, EFFECT, condition(GOB1, 'prone', true))).toStrictEqual({
      ok: false,
      error: 'no_change',
    });
  });

  test('is told there are none for a profile that is not known', async () => {
    const w = world();
    w.boards.board.profileId = 'house';
    expect(await w.ai.effect(CAMPAIGN, EFFECT, condition(GOB1, 'prone', true))).toStrictEqual({
      ok: false,
      error: 'unknown_condition',
    });
  });
});

describe('stabilising', () => {
  test('makes a dying character stable and clears its death saves', async () => {
    const w = world();
    Object.assign(w.token(ARIA), {
      hpCurrent: 0,
      deathSaves: { successes: 1, failures: 2, stable: false },
    });
    expect(await w.ai.effect(CAMPAIGN, EFFECT, { kind: 'stabilize', tokenId: ARIA })).toStrictEqual(
      {
        ok: true,
        result: {},
      },
    );
    expect(w.token(ARIA).deathSaves).toStrictEqual({ successes: 0, failures: 0, stable: true });
    expect(whats(w.combats.events)).toContain('stable');
  });

  test('refuses anyone who is not dying: a creature on its feet, one that is no character, one that is stable already', async () => {
    const w = world();
    const stabilize = (tokenId: string) =>
      w.ai.effect(CAMPAIGN, `${EFFECT}${tokenId}`, { kind: 'stabilize', tokenId });
    expect(await stabilize(ARIA)).toStrictEqual({ ok: false, error: 'not_dying' });
    w.token(GOB1).hpCurrent = 0;
    expect(await stabilize(GOB1)).toStrictEqual({ ok: false, error: 'not_dying' });
    Object.assign(w.token(BRAN), {
      hpCurrent: 0,
      deathSaves: { successes: 0, failures: 0, stable: true },
    });
    expect(await stabilize(BRAN)).toStrictEqual({ ok: false, error: 'not_dying' });
  });
});

describe('a roll of a creature', () => {
  const check = (tokenId: string, extra: Partial<Extract<EffectRequest, { kind: 'check' }>> = {}) =>
    ({
      kind: 'check',
      tokenId,
      dice: '1d20+3',
      reason: 'Sigilo',
      secret: false,
      ...extra,
    }) satisfies EffectRequest;

  test('is signed with the creature and told to the group with what it was for, when the group sees it', async () => {
    const w = world({ naturals: [12] });
    expect(await w.ai.effect(CAMPAIGN, EFFECT, check(GOB1))).toStrictEqual({
      ok: true,
      result: { total: 15, natural: 12 },
    });
    expect(w.dice.requests[0]).toMatchObject({
      spec: '1d20+3',
      purpose: 'Sigilo',
      visibility: 'public',
      rollerId: 'owner',
    });
    expect(w.combats.events).toHaveLength(1);
    expect(w.combats.events[0]).toMatchObject({
      actor: { kind: 'ai_gm' },
      kind: 'combat_roll',
      visibility: 'all',
      body: { what: 'check', who: { token_id: GOB1 }, total: 15, natural: 12, label: 'Sigilo' },
    });
    expect(w.token(GOB1).hpCurrent).toBe(7);
    expect(w.boards.board.version).toBe(7);
  });

  test('is for the game master alone when it asked so or the group does not see the creature', async () => {
    const w = world({ naturals: [12, 12] });
    await w.ai.effect(CAMPAIGN, EFFECT, check(GOB1, { secret: true }));
    await w.ai.effect(CAMPAIGN, `${EFFECT}2`, check(SHADE));
    expect(w.dice.requests.map(({ visibility, purpose }) => [visibility, purpose])).toStrictEqual([
      ['gm', 'Tirada'],
      ['gm', 'Tirada'],
    ]);
    expect(w.combats.events.map(({ visibility }) => visibility)).toStrictEqual(['gm', 'gm']);
    expect(w.combats.events[0]?.body.label).toBe('Sigilo');
  });

  test('keeps what it was for from the group when the creature is not what it looks', async () => {
    const w = world({ naturals: [12] });
    w.token(GOB1).cover = { label: 'Aldeano', side: 'neutral', portrait: null };
    await w.ai.effect(CAMPAIGN, EFFECT, check(GOB1));
    expect(w.dice.requests[0]).toMatchObject({ purpose: 'Tirada', visibility: 'public' });
    const lines = w.combats.events;
    expect(lines.map(({ visibility }) => visibility)).toStrictEqual(['gm', 'all']);
    expect(lines[0]?.body.label).toBe('Sigilo');
    expect(lines[1]?.body).not.toHaveProperty('label');
  });

  test('refuses a notation a line cannot hold, and says why a roll failed', async () => {
    const w = world({ naturals: [12] });
    const long = `1d20${'+1'.repeat(33)}`;
    expect(await w.ai.effect(CAMPAIGN, EFFECT, check(GOB1, { dice: long }))).toStrictEqual({
      ok: false,
      error: 'dice_too_long',
    });
    expect(w.dice.requests).toStrictEqual([]);
    w.dice.failNext('rate_limited');
    expect(await w.ai.effect(CAMPAIGN, EFFECT, check(GOB1))).toStrictEqual({
      ok: false,
      error: 'rate_limited',
    });
    expect(w.combats.events).toStrictEqual([]);
  });
});

describe('a saving throw nobody causes', () => {
  const save = (tokenId: string, extra: Partial<Extract<EffectRequest, { kind: 'save' }>> = {}) =>
    ({
      kind: 'save',
      tokenId,
      label: 'Losa suelta',
      abilityId: 'dex',
      dc: 12,
      damage: '5',
      damageTypeId: 'piercing',
      halfOnSuccess: true,
      conditionId: null,
      ...extra,
    }) satisfies EffectRequest;

  test('takes all the damage on a failure, outside a combat, and tells the group who saved and against what', async () => {
    const w = world({ naturals: [3] });
    expect(await w.ai.effect(CAMPAIGN, EFFECT, save(GOB1))).toStrictEqual({
      ok: true,
      result: { outcome: 'failure', total: 3, natural: 3, damage: 5 },
    });
    expect(w.token(GOB1).hpCurrent).toBe(2);
    expect(w.dice.requests.map(({ purpose, visibility }) => [purpose, visibility])).toStrictEqual([
      ['Salvación', 'public'],
    ]);
    expect(w.combats.events.map(({ kind, visibility }) => [kind, visibility])).toStrictEqual([
      ['combat_roll', 'all'],
      ['combat_effect', 'all'],
    ]);
    expect(bodies(w.combats.events)[0]).toMatchObject({
      what: 'save',
      who: { token_id: GOB1 },
      against: 12,
      outcome: 'failure',
      label: 'Losa suelta',
    });
    expect(bodies(w.combats.events)[1]).toMatchObject({
      what: 'damage',
      amount: 5,
      damage_type_id: 'piercing',
    });
    expect(bodies(w.combats.events)[1]).not.toHaveProperty('by');
  });

  test('takes half on a success when it says so, and none when it does not', async () => {
    const half = world({ naturals: [18] });
    expect(await half.ai.effect(CAMPAIGN, EFFECT, save(GOB1))).toStrictEqual({
      ok: true,
      result: { outcome: 'success', total: 18, natural: 18, damage: 2 },
    });
    expect(half.token(GOB1).hpCurrent).toBe(5);
    const none = world({ naturals: [18] });
    const reply = await none.ai.effect(CAMPAIGN, EFFECT, save(GOB1, { halfOnSuccess: false }));
    expect(reply).toMatchObject({ result: { outcome: 'success', damage: 0 } });
    expect(none.token(GOB1).hpCurrent).toBe(7);
    expect(whats(none.combats.events)).toStrictEqual(['save']);
  });

  test('adds the condition of a failure to those the creature already has', async () => {
    const w = world({ naturals: [3] });
    Object.assign(w.token(GOB1), { conditions: ['frightened'] });
    await w.ai.effect(CAMPAIGN, EFFECT, save(GOB1, { conditionId: 'prone' }));
    expect(w.token(GOB1).conditions).toStrictEqual(['frightened', 'prone']);
  });

  test('rolls the damage dice once, before the save, and in the open when the group sees the creature', async () => {
    const w = world({ naturals: [4, 3] });
    const reply = await w.ai.effect(CAMPAIGN, EFFECT, save(GOB1, { damage: '1d6' }));
    expect(reply).toMatchObject({ result: { outcome: 'failure', damage: 4 } });
    expect(
      w.dice.requests.map(({ spec, purpose, visibility }) => [spec, purpose, visibility]),
    ).toStrictEqual([
      ['1d6', 'Daño', 'public'],
      ['1d20+0', 'Salvación', 'public'],
    ]);
  });

  test('keeps the rolls and the lines for the game master when the group does not see the creature', async () => {
    const w = world({ naturals: [3] });
    await w.ai.effect(CAMPAIGN, EFFECT, save(SHADE));
    expect(w.dice.requests[0]?.visibility).toBe('gm');
    expect(w.combats.events.every(({ visibility }) => visibility === 'gm')).toBe(true);
  });

  test('gives a condition on a failure and not on a success', async () => {
    const failed = world({ naturals: [3] });
    await failed.ai.effect(
      CAMPAIGN,
      EFFECT,
      save(GOB1, { damage: null, damageTypeId: null, conditionId: 'restrained' }),
    );
    expect(failed.token(GOB1).conditions).toStrictEqual(['restrained']);
    expect(whats(failed.combats.events)).toStrictEqual(['save', 'condition_on']);
    const passed = world({ naturals: [18] });
    const reply = await passed.ai.effect(
      CAMPAIGN,
      EFFECT,
      save(GOB1, { damage: null, damageTypeId: null, conditionId: 'restrained' }),
    );
    expect(reply).toStrictEqual({
      ok: true,
      result: { outcome: 'success', total: 18, natural: 18 },
    });
    expect(passed.token(GOB1).conditions).toStrictEqual([]);
  });

  test('says a creature that falls has fallen', async () => {
    const w = world({ naturals: [3] });
    const reply = await w.ai.effect(CAMPAIGN, EFFECT, save(GOB1, { damage: '9' }));
    expect(reply).toMatchObject({ result: { outcome: 'failure', damage: 9, fell: 'down' } });
  });

  test('fails by itself, with no roll, a creature that cannot save', async () => {
    const w = world();
    w.token(GOB1).conditions = ['unconscious'];
    expect(await w.ai.effect(CAMPAIGN, EFFECT, save(GOB1, { abilityId: 'dex' }))).toMatchObject({
      result: { outcome: 'failure', total: null, natural: null, damage: 5 },
    });
    expect(w.dice.requests).toStrictEqual([]);
  });

  describe('that bursts', () => {
    const bursting = (naturals: number[], walls: readonly number[] = []) => {
      const w = world({ naturals });
      const open = { ...openMap(12, 8), fog: false, ambientLight: 'bright' as const };
      w.boards.board.map = walls.reduce(
        (map, y) => withWall(map, { x: 5, y }, { x: 6, y }),
        open as GridMap,
      );
      for (const [id, x] of [
        [ARIA, 4],
        [GOB1, 5],
        [GOB2, 6],
        [BRAN, 9],
        [ORC, 10],
        [SHADE, 11],
      ] as const) {
        Object.assign(w.token(id), { x, y: 3, size: 1 });
      }
      return w;
    };
    const burst = { x: 5, y: 3, feet: 10 };
    const saved = (w: ReturnType<typeof world>) =>
      bodies(w.combats.events).flatMap(({ what, who }) =>
        what === 'save' ? [(who as { token_id: string }).token_id] : [],
      );

    test('is made by everybody within its reach against the same damage, whoever set it off first', async () => {
      const w = bursting([4, 3, 18, 3]);
      const reply = await w.ai.effect(CAMPAIGN, EFFECT, save(GOB1, { damage: '1d6', burst }));
      expect(saved(w)).toStrictEqual([GOB1, ARIA, GOB2]);
      expect(w.dice.requests.filter(({ spec }) => spec === '1d6')).toHaveLength(1);
      expect(reply).toMatchObject({ ok: true, result: { outcome: 'failure', damage: 4 } });
      const { saves } = (reply as unknown as { result: { saves: string } }).result;
      expect(JSON.parse(saves)).toMatchObject([
        { tokenId: GOB1, damage: 4 },
        { tokenId: ARIA, damage: 2 },
        { tokenId: GOB2, damage: 4 },
      ]);
    });

    test('is drawn before the saves, as caused by nobody', async () => {
      const w = bursting([3, 3, 3]);
      await w.ai.effect(CAMPAIGN, EFFECT, save(GOB1, { burst }));
      const [drawn, first] = w.combats.events;
      expect(drawn).toMatchObject({
        kind: 'combat_area',
        visibility: 'all',
        body: { who: null, shape: 'sphere', damage_type_id: 'piercing' },
      });
      expect(drawn?.body.cells).toHaveLength(13);
      expect(first?.kind).toBe('combat_roll');
    });

    test('spares whoever a wall shelters', async () => {
      const w = bursting([3, 3], [0, 1, 2, 3, 4, 5, 6, 7]);
      await w.ai.effect(CAMPAIGN, EFFECT, save(GOB1, { burst }));
      expect(saved(w)).toStrictEqual([GOB1, ARIA]);
      expect(w.token(GOB2).hpCurrent).toBe(7);
      const cells = w.combats.events[0]?.body.cells as number[];
      expect(cells.map((code) => cellOfCode(code).x)).toStrictEqual(
        expect.not.arrayContaining([6]),
      );
      expect(cells).toHaveLength(9);
    });

    test('catches whoever set it off wherever they are, and any cell of a large one', async () => {
      const w = bursting([3, 3, 3, 3, 3]);
      Object.assign(w.token(ORC), { x: 7, size: 2 });
      await w.ai.effect(CAMPAIGN, EFFECT, save(BRAN, { burst }));
      expect(saved(w)[0]).toBe(BRAN);
      expect(saved(w)).toContain(ORC);
    });

    test('goes on for the rest when whoever set it off cannot be hurt, and is refused with nobody', async () => {
      const w = bursting([3, 3]);
      Object.assign(w.token(GOB1), { hpCurrent: 0 });
      expect(await w.ai.effect(CAMPAIGN, EFFECT, save(GOB1, { burst }))).toMatchObject({
        ok: true,
      });
      expect(saved(w)).toStrictEqual([ARIA, GOB2]);
      const alone = bursting([]);
      Object.assign(alone.token(GOB1), { x: 0, y: 7, hpCurrent: 0 });
      const nowhere = { x: 0, y: 7, feet: 5 };
      expect(await alone.ai.effect(CAMPAIGN, EFFECT, save(GOB1, { burst: nowhere }))).toStrictEqual(
        { ok: false, error: 'invalid_target' },
      );
    });
  });

  test('refuses what has nothing to say, a creature that is down, and a request that is not well made', async () => {
    const w = world();
    w.token(GOB1).conditions = ['unconscious'];
    expect(
      await w.ai.effect(CAMPAIGN, EFFECT, save(GOB1, { damage: null, damageTypeId: null })),
    ).toStrictEqual({ ok: false, error: 'no_change' });
    w.token(GOB2).hpCurrent = 0;
    expect(await w.ai.effect(CAMPAIGN, EFFECT, save(GOB2))).toStrictEqual({
      ok: false,
      error: 'invalid_target',
    });
    w.token(ORC).copyOf = GOB1;
    expect(await w.ai.effect(CAMPAIGN, EFFECT, save(ORC))).toStrictEqual({
      ok: false,
      error: 'invalid_target',
    });
    w.token(ORC).copyOf = null;
    expect(await w.ai.effect(CAMPAIGN, EFFECT, save(ORC, { damageTypeId: 'Fire!' }))).toStrictEqual(
      {
        ok: false,
        error: 'invalid_save',
      },
    );
    expect(await w.ai.effect(CAMPAIGN, EFFECT, save(ORC, { damageTypeId: null }))).toStrictEqual({
      ok: false,
      error: 'invalid_save',
    });
    expect(await w.ai.effect(CAMPAIGN, EFFECT, save(ORC, { damage: '1d6+x' }))).toStrictEqual({
      ok: false,
      error: 'invalid_save',
    });
    expect(await w.ai.effect(CAMPAIGN, EFFECT, save(ORC, { conditionId: 'wet' }))).toStrictEqual({
      ok: false,
      error: 'unknown_condition',
    });
    expect(w.combats.events).toStrictEqual([]);
  });

  test('refuses a condition for a profile that has none', async () => {
    const w = world();
    w.boards.board.profileId = 'house';
    expect(await w.ai.effect(CAMPAIGN, EFFECT, save(GOB1, { conditionId: 'prone' }))).toStrictEqual(
      { ok: false, error: 'unknown_condition' },
    );
  });

  test('says why a roll failed, and writes nothing', async () => {
    const w = world({ naturals: [3] });
    w.dice.failNext('rate_limited');
    expect(await w.ai.effect(CAMPAIGN, EFFECT, save(GOB1))).toStrictEqual({
      ok: false,
      error: 'rate_limited',
    });
    expect(w.combats.events).toStrictEqual([]);
  });

  test('is written once, as part of the turn, when a combat is on', async () => {
    const w = world({ naturals: [3] });
    const written = spy(w);
    await w.ai.effect(CAMPAIGN, EFFECT, save(GOB1));
    expect(written).toHaveLength(1);
    expect(await w.ai.effect(CAMPAIGN, EFFECT, save(GOB1))).toMatchObject({ replayed: true });
    expect(w.token(GOB1).hpCurrent).toBe(2);
  });
});

describe('asking twice, and the board moving', () => {
  test('writes once and says the second time that it was done', async () => {
    const w = world();
    await w.ai.effect(CAMPAIGN, EFFECT, damage(GOB1, 3));
    expect(await w.ai.effect(CAMPAIGN, EFFECT, damage(GOB1, 3))).toStrictEqual({
      ok: true,
      result: {},
      replayed: true,
    });
    expect(w.token(GOB1).hpCurrent).toBe(4);
    expect(w.combats.events).toHaveLength(1);
  });

  test('says it was done when it is done between looking and writing', async () => {
    const w = world();
    const key = await uuidFromKey(
      webCryptoSha256,
      await uuidFromKey(webCryptoSha256, EFFECT, 0),
      0,
    );
    w.combats.beforeApply(() => {
      w.combats.keys.push(key);
    });
    expect(await w.ai.effect(CAMPAIGN, EFFECT, damage(GOB1, 3))).toStrictEqual({
      ok: true,
      result: {},
      replayed: true,
    });
    expect(w.token(GOB1).hpCurrent).toBe(7);
  });

  test('works it out again from the start when the board moved, with the same dice', async () => {
    const w = world({ naturals: [12] });
    w.combats.beforeApply(() => {
      w.boards.board.version += 1;
    });
    const reply = await w.ai.effect(CAMPAIGN, EFFECT, {
      kind: 'check',
      tokenId: GOB1,
      dice: '1d20',
      reason: 'Sigilo',
      secret: false,
    });
    expect(reply).toStrictEqual({ ok: true, result: { total: 12, natural: 12 } });
    expect(w.dice.requests).toHaveLength(2);
    expect(w.dice.requests[0]?.requestKey).toBe(w.dice.requests[1]?.requestKey);
  });

  test('gives up when it moves again', async () => {
    const w = world();
    const move = () => {
      w.boards.board.version += 1;
      w.combats.beforeApply(move);
    };
    w.combats.beforeApply(move);
    expect(await w.ai.effect(CAMPAIGN, EFFECT, damage(GOB1, 3))).toStrictEqual({
      ok: false,
      error: 'conflict',
    });
    expect(w.token(GOB1).hpCurrent).toBe(7);
  });

  test('goes through the combat when one began meanwhile', async () => {
    const w = world();
    w.combats.beforeApply(() => {
      w.combats.combat = {
        id: 'c1',
        campaignId: CAMPAIGN,
        boardId: w.boards.board.id,
        round: 1,
        position: 1,
        version: 1,
        combatants: [],
      };
    });
    expect(await w.ai.effect(CAMPAIGN, EFFECT, damage(GOB1, 3))).toStrictEqual({
      ok: true,
      result: { damage: 3, hitPoints: 4 },
    });
    expect(w.combats.keys).toHaveLength(1);
  });
});

describe('what happens in a combat', () => {
  const NATURALS = [5, 4, 18, 10];
  async function fighting() {
    const w = world({ naturals: [...NATURALS] });
    const started = await w.start(GM, {
      campaignId: CAMPAIGN,
      requestKey: KEY,
      tokenIds: [ARIA, BRAN, GOB1, GOB2, ORC],
    });
    expect(started.ok).toBe(true);
    return w;
  }

  test('is part of the turn: it is written through the combat, with the turn it saw', async () => {
    const w = await fighting();
    const before = w.combats.keys.length;
    expect(await w.ai.effect(CAMPAIGN, EFFECT, damage(ARIA, 3))).toStrictEqual({
      ok: true,
      result: { damage: 3, hitPoints: 7 },
    });
    expect(w.combats.keys).toHaveLength(before + 1);
    expect(w.token(ARIA).hpCurrent).toBe(7);
  });

  test('reads the board of the combat and is refused when the turn moved', async () => {
    const w = await fighting();
    w.combats.beforeApply(() => {
      (w.combats.combat as { position: number }).position += 1;
    });
    expect(await w.ai.effect(CAMPAIGN, EFFECT, damage(ARIA, 3))).toStrictEqual({
      ok: false,
      error: 'turn_moved',
    });
    expect(w.token(ARIA).hpCurrent).toBe(10);
  });

  test('is told when there is no board to work on, or no rules', async () => {
    const w = world();
    w.combats.campaign.activeBoardId = null;
    expect(await w.ai.effect(CAMPAIGN, EFFECT, damage(GOB1, 1))).toStrictEqual({
      ok: false,
      error: 'board_not_found',
    });
    w.combats.campaign.activeBoardId = 'b0000000-0000-4000-8000-0000000000ff';
    expect(await w.ai.effect(CAMPAIGN, EFFECT, damage(GOB1, 1))).toStrictEqual({
      ok: false,
      error: 'board_not_found',
    });
    const blind = createAiCombat({ ...world().aiDeps, visionFor: () => null }, GM_SEAT);
    expect(await blind.effect(CAMPAIGN, EFFECT, damage(GOB1, 1))).toStrictEqual({
      ok: false,
      error: 'unavailable',
    });
    w.combats.campaign.profileId = 'house';
    expect(await w.ai.effect(CAMPAIGN, EFFECT, damage(GOB1, 1))).toStrictEqual({
      ok: false,
      error: 'unavailable',
    });
    w.combats.campaignOf = async () => null;
    expect(await w.ai.effect(CAMPAIGN, EFFECT, damage(GOB1, 1))).toStrictEqual({
      ok: false,
      error: 'unavailable',
    });
  });
});

describe('what is written besides the lines', () => {
  test('is the token and the sheet of a character that is hurt, and no sheet for a creature that has none', async () => {
    const w = world();
    const written = spy(w);
    await w.ai.effect(CAMPAIGN, EFFECT, damage(ARIA, 3));
    await w.ai.effect(CAMPAIGN, `${EFFECT}2`, damage(GOB1, 3));
    expect(written.map(({ sheets }) => sheets.length)).toStrictEqual([1, 0]);
    expect(written[0]?.sheets).toStrictEqual([
      { characterId: 'ch-aria', current: 7, temporary: 0 },
    ]);
    expect(written[1]?.sheets).toStrictEqual([]);
  });

  test('hurts a creature the rules know nothing else about', async () => {
    const w = world();
    w.fighters.of = async () => new Map();
    expect(await w.ai.effect(CAMPAIGN, EFFECT, damage(GOB1, 3))).toStrictEqual({
      ok: true,
      result: { damage: 3, hitPoints: 4 },
    });
  });

  test('is a plain hit, never a critical one: a character at 0 takes one failed death save', async () => {
    const w = world();
    Object.assign(w.token(ARIA), {
      hpCurrent: 0,
      conditions: ['unconscious'],
      deathSaves: { successes: 0, failures: 0, stable: false },
    });
    await w.ai.effect(CAMPAIGN, EFFECT, damage(ARIA, 3));
    expect(w.token(ARIA).deathSaves).toMatchObject({ failures: 1 });
  });

  test('names the condition of a character that faints', async () => {
    const w = world();
    await w.ai.effect(CAMPAIGN, EFFECT, damage(ARIA, 12));
    const lines = bodies(w.combats.events).filter(({ what }) => what === 'condition_on');
    expect(lines).toMatchObject([{ condition_id: 'unconscious', who: { token_id: ARIA } }]);
  });

  test('writes the sheet of a character that is healed and nothing of a creature that has none', async () => {
    const w = world();
    Object.assign(w.token(ARIA), { hpCurrent: 4 });
    w.token(GOB1).hpCurrent = 4;
    const written = spy(w);
    await w.ai.effect(CAMPAIGN, EFFECT, { kind: 'heal', tokenId: ARIA, amount: 3 });
    await w.ai.effect(CAMPAIGN, `${EFFECT}2`, { kind: 'heal', tokenId: GOB1, amount: 3 });
    expect(written[0]?.sheets).toStrictEqual([{ characterId: 'ch-aria', current: 7 }]);
    expect(written[1]?.sheets).toStrictEqual([]);
    expect(written.map(({ tokens }) => tokens)).toStrictEqual([
      [{ id: ARIA, hpCurrent: 7 }],
      [{ id: GOB1, hpCurrent: 7 }],
    ]);
  });

  test('revives only a character that was down: its death saves and its unconscious condition go', async () => {
    const w = world();
    Object.assign(w.token(ARIA), {
      hpCurrent: 0,
      conditions: ['prone', 'unconscious'],
      deathSaves: { successes: 1, failures: 1, stable: false },
    });
    w.token(GOB1).hpCurrent = 0;
    const written = spy(w);
    await w.ai.effect(CAMPAIGN, EFFECT, { kind: 'heal', tokenId: ARIA, amount: 3 });
    await w.ai.effect(CAMPAIGN, `${EFFECT}2`, { kind: 'heal', tokenId: GOB1, amount: 3 });
    expect(written.map(({ tokens }) => tokens)).toStrictEqual([
      [
        {
          id: ARIA,
          hpCurrent: 3,
          deathSuccesses: 0,
          deathFailures: 0,
          stable: false,
          conditions: ['prone'],
        },
      ],
      [{ id: GOB1, hpCurrent: 3 }],
    ]);
  });

  test('writes no sheet for a condition, a stabilising or a roll', async () => {
    const w = world();
    Object.assign(w.token(ARIA), {
      hpCurrent: 0,
      deathSaves: { successes: 0, failures: 1, stable: false },
    });
    w.dice.naturals.push(10);
    const written = spy(w);
    await w.ai.effect(CAMPAIGN, EFFECT, {
      kind: 'condition',
      tokenId: ARIA,
      conditionId: 'prone',
      on: true,
    });
    await w.ai.effect(CAMPAIGN, `${EFFECT}2`, { kind: 'stabilize', tokenId: ARIA });
    await w.ai.effect(CAMPAIGN, `${EFFECT}3`, {
      kind: 'check',
      tokenId: GOB1,
      dice: '1d20',
      reason: 'x',
      secret: false,
    });
    expect(written.map(({ sheets }) => sheets)).toStrictEqual([[], [], []]);
  });

  test('accepts a notation of exactly the longest a line holds', async () => {
    const w = world({ naturals: [10] });
    const dice = `1d20${'+1'.repeat(30)}`;
    expect(dice).toHaveLength(64);
    expect(
      await w.ai.effect(CAMPAIGN, EFFECT, {
        kind: 'check',
        tokenId: GOB1,
        dice,
        reason: 'x',
        secret: false,
      }),
    ).toMatchObject({ ok: true });
  });
});

describe('asking again', () => {
  test('says it was done even when what it did cannot be done again', async () => {
    const w = world();
    w.token(GOB1).hpCurrent = 4;
    const heal = { kind: 'heal', tokenId: GOB1, amount: 3 } as const;
    await w.ai.effect(CAMPAIGN, EFFECT, heal);
    expect(await w.ai.effect(CAMPAIGN, EFFECT, heal)).toStrictEqual({
      ok: true,
      result: {},
      replayed: true,
    });
  });

  test('says it was done when the same request got in between the check and the write of the second try', async () => {
    const w = world();
    w.combats.beforeApply(() => {
      w.boards.board.version += 1;
      const real = w.combats.applyOutside;
      w.combats.applyOutside = async (input) => {
        w.combats.keys.push(input.requestKey);
        return real(input);
      };
    });
    expect(await w.ai.effect(CAMPAIGN, EFFECT, damage(GOB1, 3))).toStrictEqual({
      ok: true,
      result: {},
      replayed: true,
    });
    expect(w.token(GOB1).hpCurrent).toBe(7);
  });

  test('tries exactly twice before it gives up on a board that keeps moving', async () => {
    const w = world();
    let tries = 0;
    const move = () => {
      tries += 1;
      w.boards.board.version += 1;
      w.combats.beforeApply(move);
    };
    w.combats.beforeApply(move);
    expect(await w.ai.effect(CAMPAIGN, EFFECT, damage(GOB1, 3))).toStrictEqual({
      ok: false,
      error: 'conflict',
    });
    expect(tries).toBe(2);
  });
});

describe('a feature that heals, with no combat on', () => {
  const pool = { id: 'lay-on-hands', max: 15, onShortRest: 0 };
  const resting = (spent = 0) => {
    const w = world();
    const hands = { economy: 'bonus', counter: pool, spent } as const;
    const breath = { id: 'second-wind-uses', max: 2, onShortRest: 1 };
    w.fighters.fighters.set(ARIA, {
      initiativeModifier: 0,
      attacksPerAction: 1,
      features: [
        { id: 'lay-on-hands', ...hands },
        { id: 'cure-poison', cost: 5, ...hands },
        { id: 'second-wind', economy: 'bonus', healing: '1d10+3', counter: breath, spent: 0 },
      ],
    });
    Object.assign(w.token(ARIA), { hpCurrent: 4, hpMax: 28 });
    Object.assign(w.token(BRAN), { hpCurrent: 2, hpMax: 10, x: 7, y: 7 });
    const use = (featureId: HealingFeatureId, over: object = {}) =>
      w.ai.effect(CAMPAIGN, EFFECT, { kind: 'feature', tokenId: ARIA, featureId, ...over });
    return { ...w, use, written: spy(w) };
  };
  const no = (error: string) => ({ ok: false, error });

  test('is unknown to someone with no sheet to read', async () => {
    const w = resting(0);
    w.fighters.of = async () => new Map();
    expect(await w.use('lay-on-hands')).toStrictEqual(no('unknown_feature'));
    expect(w.written).toStrictEqual([]);
  });

  test('mends whoever is named, however far, and spends the points it gives', async () => {
    const w = resting(3);
    const reply = await w.use('lay-on-hands', { targetId: BRAN, amount: 5 });
    expect(reply).toStrictEqual({ ok: true, result: { poolLeft: 7 } });
    expect(w.token(BRAN).hpCurrent).toBe(7);
    expect(w.written).toMatchObject([
      {
        sheets: [
          { characterId: 'ch-bran', current: 7 },
          { characterId: 'ch-aria', use: { counterId: 'lay-on-hands', max: 15, uses: 5 } },
        ],
      },
    ]);
    expect(bodies(w.combats.events)).toMatchObject([
      { what: 'action', action_id: 'lay-on-hands', who: { token_id: ARIA } },
      { what: 'heal', amount: 5, who: { token_id: BRAN } },
    ]);
  });

  test('mends its own with nobody named, no further than the pool goes', async () => {
    const w = resting(9);
    expect(await w.use('lay-on-hands')).toStrictEqual({ ok: true, result: { poolLeft: 0 } });
    expect(w.token(ARIA).hpCurrent).toBe(10);
  });

  test('ends a poisoning for 5 points of the pool', async () => {
    const w = resting(10);
    w.token(BRAN).conditions = ['poisoned', 'prone'];
    const reply = await w.use('cure-poison', { targetId: BRAN });
    expect(reply).toStrictEqual({ ok: true, result: { poolLeft: 0 } });
    expect(w.token(BRAN).conditions).toStrictEqual(['prone']);
    const paid = { characterId: 'ch-aria', use: { counterId: 'lay-on-hands', max: 15, uses: 5 } };
    expect(w.written).toMatchObject([{ sheets: [paid] }]);
    expect(await w.use('cure-poison', { targetId: BRAN })).toMatchObject({ replayed: true });
  });

  test('rolls a second wind for whoever takes it, whomever is named', async () => {
    const w = resting();
    w.dice.naturals.push(6);
    const reply = await w.use('second-wind', { targetId: BRAN });
    expect(reply).toStrictEqual({ ok: true, result: { poolLeft: 1 } });
    expect(w.dice.requests[0]).toMatchObject({ spec: '1d10+3', purpose: 'Tomar aliento' });
    expect([w.token(ARIA).hpCurrent, w.token(BRAN).hpCurrent]).toStrictEqual([13, 2]);
    const paid = { current: 13, use: { counterId: 'second-wind-uses', max: 2, uses: 1 } };
    expect(w.written).toMatchObject([{ sheets: [paid] }]);
  });

  test('is refused, writing nothing, when it is spent, not its own or for nobody it can mend', async () => {
    const spent = resting(11);
    spent.token(ARIA).conditions = ['poisoned'];
    expect(await spent.use('cure-poison')).toStrictEqual(no('no_uses_left'));
    expect(await resting(15).use('lay-on-hands')).toStrictEqual(no('no_uses_left'));
    const w = resting();
    expect(await w.use('lay-on-hands', { tokenId: BRAN })).toStrictEqual(no('unknown_feature'));
    expect(await w.use('lay-on-hands', { tokenId: GOB1 })).toStrictEqual(no('unknown_feature'));
    expect(await w.use('lay-on-hands', { targetId: KEY })).toStrictEqual(no('target_not_found'));
    expect(await w.use('lay-on-hands', { targetId: GOB1 })).toStrictEqual(no('at_full_health'));
    expect(await w.use('cure-poison')).toStrictEqual(no('not_poisoned'));
    w.token(GOB1).copyOf = GOB2;
    expect(await w.use('lay-on-hands', { targetId: GOB1 })).toStrictEqual(no('invalid_target'));
    w.token(ARIA).hpCurrent = 0;
    expect(await w.use('lay-on-hands')).toStrictEqual(no('cannot_act'));
    expect(w.written).toStrictEqual([]);
  });

  test('waits for its turn in a combat', async () => {
    const w = resting();
    w.dice.naturals.push(10, 10);
    const begun = await w.start(GM, {
      campaignId: CAMPAIGN,
      requestKey: KEY,
      tokenIds: [ARIA, GOB1],
    });
    expect(begun.ok).toBe(true);
    expect(await w.use('lay-on-hands')).toStrictEqual(no('combat_running'));
    expect(w.written).toStrictEqual([]);
  });

  test('is of a character, with a counter', async () => {
    const w = resting();
    const { features = [], ...rest } = w.fighters.fighters.get(ARIA) as Fighter;
    w.fighters.fighters.set(GOB1, { ...rest, features });
    expect(await w.use('lay-on-hands', { tokenId: GOB1, targetId: BRAN })).toStrictEqual(
      no('unknown_feature'),
    );
    w.fighters.fighters.set(ARIA, {
      ...rest,
      features: features.map((one) => ({ ...one, counter: null })),
    });
    expect(await w.use('lay-on-hands')).toStrictEqual(no('unknown_feature'));
  });
});
