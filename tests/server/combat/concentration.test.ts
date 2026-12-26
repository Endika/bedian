import { describe, expect, test } from 'vitest';
import { srdCombat } from '../../../src/domain/mechanics/srd/srdCombat';
import type { MoveSpend } from '../../../src/server/board/ports';
import { createAiCombat, GM_SEAT } from '../../../src/server/combat/aiCombat';
import {
  type ConcentrationStore,
  createConcentrationWatch,
  createLostSpells,
  watchedBoards,
  watchedCombats,
} from '../../../src/server/combat/concentration';
import { ARIA, BRAN, CAMPAIGN, cast, GOB1, world } from './world';

type Test = Parameters<ConcentrationStore['tested']>[0];

const EFFECT = 'f0000000-0000-4000-8000-0000000000e1';
const ACTOR = { kind: 'ai_gm' } as const;

function setup(
  options: {
    naturals?: number[];
    holds?: string[];
    down?: boolean;
    tokens?: ReturnType<typeof cast>;
  } = {},
) {
  const w = world({
    naturals: options.naturals ?? [],
    ...(options.tokens && { tokens: options.tokens }),
  });
  const held = new Set(options.holds ?? ['ch-aria']);
  const asked: (readonly string[])[] = [];
  const tests: Test[] = [];
  const logs: string[] = [];
  const lost = createLostSpells();
  const concentrations: ConcentrationStore = {
    async of(ids) {
      asked.push(ids);
      if (options.down) throw new Error('down');
      return ids
        .filter((id) => held.has(id))
        .map((characterId) => ({ characterId, spellId: 'web', level: 2 }));
    },
    async end(characterId) {
      held.delete(characterId);
    },
    async tested(one) {
      tests.push(one);
      if (!one.kept) held.delete(one.characterId);
    },
  };
  w.fighters.fighters.set(ARIA, {
    initiativeModifier: 0,
    attacksPerAction: 1,
    saveBonuses: { con: 3 },
  });
  const watch = createConcentrationWatch({
    store: w.boards,
    combats: w.combats,
    concentrations,
    fighters: w.fighters,
    roller: w.dice.roller,
    combatFor: w.aiDeps.combatFor,
    sha256: w.aiDeps.sha256,
    log: (code) => logs.push(code),
    onLost: lost.add,
  });
  const combats = watchedCombats(w.combats, watch);
  const ai = createAiCombat({ ...w.aiDeps, combats }, GM_SEAT);
  const hurt = (tokenId: string, amount: number) =>
    ai.effect(CAMPAIGN, EFFECT, { kind: 'damage', tokenId, amount, damageTypeId: null });
  return { ...w, ai, combats, watch, hurt, held, asked, tests, logs, lost };
}

describe('the difficulty of keeping a spell up', () => {
  test.each([
    [1, 10],
    [21, 10],
    [22, 11],
    [59, 29],
    [80, 30],
  ])('after %i of damage is %i', (damage, dc) => {
    expect(srdCombat.concentrationDc(damage)).toBe(dc);
  });
});

describe('a character that concentrates', () => {
  test('and is hurt saves with its Constitution, and goes on with a success', async () => {
    const w = setup({ naturals: [7] });
    expect(await w.hurt(ARIA, 4)).toMatchObject({ ok: true });
    expect(w.dice.requests).toMatchObject([
      { spec: '1d20+3', campaignId: CAMPAIGN, rollerId: 'owner' },
    ]);
    expect(w.tests).toHaveLength(1);
    expect(w.tests[0]).toMatchObject({ campaignId: CAMPAIGN, characterId: 'ch-aria', kept: true });
    expect(w.tests[0]?.events[0]).toMatchObject({
      actor: ACTOR,
      kind: 'combat_roll',
      body: { label: 'Concentración' },
    });
    expect(w.tests[0]?.requestKey).not.toBe(w.dice.requests[0]?.requestKey);
    expect(w.held).toContain('ch-aria');
    expect(w.lost.take(CAMPAIGN)).toStrictEqual([]);
  });

  test('loses it with a failure', async () => {
    const w = setup({ naturals: [6] });
    await w.hurt(ARIA, 4);
    expect(w.tests).toMatchObject([{ kept: false }]);
    expect(w.held.size).toBe(0);
    expect(w.lost.take('other')).toStrictEqual([]);
    expect(w.lost.take(CAMPAIGN)).toStrictEqual(['Aria: web']);
    expect(w.lost.take(CAMPAIGN)).toStrictEqual([]);
  });

  test('loses it with no roll when it falls', async () => {
    const w = setup();
    await w.hurt(ARIA, 10);
    expect(w.dice.requests).toStrictEqual([]);
    expect(w.tests).toStrictEqual([]);
    expect(w.held.size).toBe(0);
    expect(w.lost.take(CAMPAIGN)).toStrictEqual(['Aria: web']);
  });

  test('loses it with no roll when a condition stops it from acting', async () => {
    const w = setup();
    await w.ai.effect(CAMPAIGN, EFFECT, {
      kind: 'condition',
      tokenId: ARIA,
      conditionId: 'unconscious',
      on: true,
    });
    expect(w.held.size).toBe(0);
  });

  test('keeps it, with no roll, under one that lets it act', async () => {
    const w = setup();
    await w.ai.effect(CAMPAIGN, EFFECT, {
      kind: 'condition',
      tokenId: ARIA,
      conditionId: 'prone',
      on: true,
    });
    expect(w.held.size).toBe(1);
    expect(w.tests).toStrictEqual([]);
  });

  test('is not tested by what happens to another, nor twice for the same blow', async () => {
    const w = setup({ naturals: [20] });
    await w.hurt(BRAN, 4);
    expect(w.asked).toStrictEqual([['ch-bran']]);
    expect(w.tests).toStrictEqual([]);
    const again = setup({ naturals: [20] });
    await again.hurt(ARIA, 4);
    await again.hurt(ARIA, 4);
    expect(again.tests).toHaveLength(1);
  });

  test('is not looked for when a creature is hurt, or somebody is healed', async () => {
    const w = setup();
    await w.hurt(GOB1, 3);
    w.token(ARIA).hpCurrent = 5;
    await w.ai.effect(CAMPAIGN, EFFECT.replace('e1', 'e2'), {
      kind: 'heal',
      tokenId: ARIA,
      amount: 2,
    });
    expect(w.asked).toStrictEqual([]);
  });

  test('is not put to the test by what happens to a copy of it', async () => {
    const copy = { ...(cast()[0] as ReturnType<typeof cast>[number]), id: 'copy', copyOf: ARIA };
    const w = setup({ tokens: [...cast(), copy], naturals: [20] });
    await w.hurt(ARIA, 4);
    expect(w.tests).toHaveLength(1);
  });
});

describe('several blows of one walk', () => {
  const write = (blows: number[]) => ({
    boardId: 'b0000000-0000-4000-8000-000000000001',
    requestKey: EFFECT,
    tokens: [{ id: ARIA, blows }],
    events: [{ actor: ACTOR, kind: 'combat_effect', visibility: 'all', body: {} }] as const,
  });

  test('ask for a save each, until one fails', async () => {
    const w = setup({ naturals: [20, 1, 20] });
    await w.watch(write([4, 5, 6]));
    expect(w.tests.map(({ kept }) => kept)).toStrictEqual([true, false]);
    expect(new Set(w.tests.map(({ requestKey }) => requestKey)).size).toBe(2);
  });

  test('that did no damage ask for none', async () => {
    const w = setup({ naturals: [20] });
    await w.watch(write([0, 1]));
    expect(w.tests).toHaveLength(1);
  });

  test('are looked at once the walk is written, and only if it provoked them', async () => {
    const w = setup({ naturals: [20] });
    let ok = true;
    const boards = watchedBoards(
      {
        ...w.boards,
        moveToken: async () => (ok ? { ok, version: 1 } : { ok, error: 'stale' as const }),
      },
      w.watch,
    );
    const { boardId, ...attack } = write([4]);
    const spend = (more: object) =>
      ({ combatId: 'x', round: 1, position: 0, feet: 5, ...more }) as unknown as MoveSpend;
    const sight = {} as Parameters<typeof boards.moveToken>[4];
    const walk = (spent?: MoveSpend) =>
      boards.moveToken(boardId, ARIA, { x: 1, y: 1 }, 7, sight, spent);
    await walk();
    await walk(spend({}));
    ok = false;
    await walk(spend({ attack }));
    expect(w.asked).toStrictEqual([]);
    ok = true;
    expect(await walk(spend({ attack }))).toStrictEqual({ ok: true, version: 1 });
    expect(w.tests).toHaveLength(1);
  });
});

test('the spells that broke are kept in order until somebody asks', () => {
  const lost = createLostSpells();
  lost.add('c1', 'a');
  lost.add('c1', 'b');
  expect(lost.take('c1')).toStrictEqual(['a', 'b']);
});

describe('what was written stands', () => {
  test('when the concentration cannot be looked at, which is logged', async () => {
    const w = setup({ down: true });
    expect(await w.hurt(ARIA, 4)).toMatchObject({ ok: true });
    expect(w.logs).toStrictEqual(['concentration_threw']);
  });

  test('when the save cannot be rolled, and the spell goes on', async () => {
    const w = setup();
    w.dice.failNext('unavailable');
    expect(await w.hurt(ARIA, 4)).toMatchObject({ ok: true });
    expect(w.logs).toStrictEqual(['concentration_threw']);
    expect(w.held.size).toBe(1);
  });

  test('when the board is gone meanwhile', async () => {
    const w = setup();
    await w.watch({
      boardId: 'gone',
      requestKey: EFFECT,
      tokens: [{ id: ARIA, blows: [3] }],
      events: [],
    });
    expect([w.asked, w.logs]).toStrictEqual([[], []]);
  });
});
