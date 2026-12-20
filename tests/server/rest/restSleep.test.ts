import { describe, expect, test } from 'vitest';
import { webCryptoSha256 } from '../../../src/application/dice/verifyCommitment';
import { idsFromKey } from '../../../src/server/combat/uuidFromKey';
import type { RestBoard } from '../../../src/server/rest/ports';
import { ALDARA, ANA, BRUNO, CAMPAIGN, GM, KEY, sheet } from './restFixtures';
import { OWNER, world } from './restWorld';

const asked = { campaignId: CAMPAIGN };
const apply = (extra: object = {}) => ({
  campaignId: CAMPAIGN,
  requestKey: KEY,
  day: 4,
  kind: 'sleepless',
  ...extra,
});
const sleepKey = (characterId: string, night: number) =>
  idsFromKey(webCryptoSha256, `${KEY}:${characterId}:${night}:sleep`)();

/** Rolls what is said, in the order the dice are asked for, and a 4 when the list is over. */
const rolling = (...totals: number[]) => {
  const left = [...totals];
  return { roll: () => left.shift() ?? 4 };
};

/** A table that asks the save. Aldara has two levels of exhaustion and Bruno none. */
function asking(options: Parameters<typeof world>[0] = {}) {
  const w = world(options);
  w.state.sleepSaves = true;
  return w;
}

/** Gives a token of the table that many levels of exhaustion. */
const tire = (w: ReturnType<typeof world>, tokenIndex: number, level: number) => {
  const found = w.state.boards[0] as RestBoard;
  w.state.boards[0] = {
    ...found,
    tokens: found.tokens.map((token, at) =>
      at === tokenIndex ? { ...token, exhaustion: level } : token,
    ),
  };
};

/** A table that counts food and water too: Aldara carries three rations and no waterskin, Bruno nothing. */
function counting(options: Parameters<typeof world>[0] = {}) {
  const w = asking(options);
  w.state.needsMode = 'count';
  w.state.sheets.set(ALDARA, sheet({ updatedAt: 'stamp-a', items: { rations: 3 } }));
  return w;
}

describe('a night without sleep at a table that does not ask a save', () => {
  test('is what it always was: no dice, no counts and no line about it', async () => {
    const w = world();
    w.state.sleepless.set(ALDARA, 3);
    expect(await w.apply(GM, apply())).toStrictEqual({ ok: true, day: 5 });
    expect(w.state.rolls).toStrictEqual([]);
    expect(w.state.writes[0]?.wear).toStrictEqual([]);
    expect(w.state.writes[0]?.event.body.who).toStrictEqual([
      { name: 'Aldara' },
      { name: 'Bruno' },
    ]);
  });

  test('does not count its nights away at a table that asked once, whatever is stored', async () => {
    const w = world();
    w.state.sleepless.set(BRUNO, 9);
    await w.apply(GM, apply({ days: 2 }));
    expect(w.state.rolls).toStrictEqual([]);
  });
});

describe('the first night without sleep at a table that asks a save', () => {
  test('asks each character for a Constitution save of DC 10 with its exhaustion taken off', async () => {
    const w = asking(rolling(10, 9));
    expect(await w.apply(GM, apply())).toStrictEqual({ ok: true, day: 5 });
    expect(w.state.rolls).toStrictEqual([
      {
        campaignId: CAMPAIGN,
        rollerId: OWNER,
        requestKey: await sleepKey(ALDARA, 0),
        spec: '1d20-2',
        purpose: 'Salvación contra el cansancio de una noche sin dormir',
        visibility: 'public',
      },
      {
        campaignId: CAMPAIGN,
        rollerId: OWNER,
        requestKey: await sleepKey(BRUNO, 0),
        spec: '1d20+2',
        purpose: 'Salvación contra el cansancio de una noche sin dormir',
        visibility: 'public',
      },
    ]);
  });

  test('gives a level of exhaustion to who rolls less than the difficulty and none to who rolls it', async () => {
    const w = asking(rolling(10, 9));
    await w.apply(GM, apply());
    const [write] = w.state.writes;
    expect(write?.event.body.who).toStrictEqual([
      { name: 'Aldara', sleep_save: { total: 10, dc: 10 } },
      { name: 'Bruno', exhaustion: { from: 0, to: 1 }, sleep_save: { total: 9, dc: 10 } },
    ]);
    expect(write?.boards[0]?.tokens).toStrictEqual([
      { id: 'a0000000-0000-4000-8000-000000000002', exhaustion: 1 },
    ]);
  });

  test('writes that each has gone a night without a long rest, and recovers nothing', async () => {
    const w = asking(rolling(10, 9));
    await w.apply(GM, apply());
    expect(w.state.writes[0]?.wear).toStrictEqual([
      { characterId: ALDARA, sleeplessNights: 1 },
      { characterId: BRUNO, sleeplessNights: 1 },
    ]);
    expect(w.state.writes[0]?.sheets).toStrictEqual([
      { characterId: ALDARA, updatedAt: 'stamp-a' },
      { characterId: BRUNO, updatedAt: 'stamp-b' },
    ]);
  });

  test('adds nothing for a sheet that has no bonus to Constitution saves', async () => {
    const w = asking(rolling(10));
    w.state.sheets.set(BRUNO, sheet({ updatedAt: 'stamp-b', saveBonuses: {} }));
    await w.apply(GM, apply({ characterIds: [BRUNO] }));
    expect(w.state.rolls[0]?.spec).toBe('1d20+0');
  });

  test('asks the save of those who take part only', async () => {
    const w = asking(rolling(10));
    await w.apply(GM, apply({ characterIds: [BRUNO] }));
    expect(w.state.rolls.map(({ requestKey }) => requestKey)).toStrictEqual([
      await sleepKey(BRUNO, 0),
    ]);
    expect(w.state.writes[0]?.wear).toStrictEqual([{ characterId: BRUNO, sleeplessNights: 1 }]);
  });

  test('fails the roll of a die that cannot be rolled, and writes nothing', async () => {
    const w = asking({ roll: () => 'fail' });
    expect(await w.apply(GM, apply())).toStrictEqual({ ok: false, error: 'rate_limited' });
    expect(w.state.writes).toStrictEqual([]);
  });
});

describe('the nights in a row without a long rest', () => {
  test('raise the difficulty by 5 for each one before', async () => {
    const w = asking(rolling(15, 19));
    w.state.sleepless.set(ALDARA, 1);
    w.state.sleepless.set(BRUNO, 2);
    await w.apply(GM, apply());
    expect(w.state.writes[0]?.event.body.who).toStrictEqual([
      { name: 'Aldara', sleep_save: { total: 15, dc: 15 } },
      { name: 'Bruno', exhaustion: { from: 0, to: 1 }, sleep_save: { total: 19, dc: 20 } },
    ]);
    expect(w.state.writes[0]?.wear).toStrictEqual([
      { characterId: ALDARA, sleeplessNights: 2 },
      { characterId: BRUNO, sleeplessNights: 3 },
    ]);
  });

  test('are counted per character: one that has none starts at 10', async () => {
    const w = asking(rolling(14, 10));
    w.state.sleepless.set(ALDARA, 1);
    await w.apply(GM, apply());
    expect(w.state.writes[0]?.event.body.who).toMatchObject([
      { sleep_save: { total: 14, dc: 15 } },
      { sleep_save: { total: 10, dc: 10 } },
    ]);
  });

  test('are set back to 0 by a long rest, which asks no save', async () => {
    const w = asking();
    w.state.sleepless.set(ALDARA, 3);
    expect(await w.apply(GM, apply({ kind: 'long' }))).toStrictEqual({ ok: true, day: 5 });
    expect(w.state.rolls).toStrictEqual([]);
    expect(w.state.writes[0]?.wear).toStrictEqual([
      { characterId: ALDARA, spentHitDice: {}, sleeplessNights: 0 },
      { characterId: BRUNO, sleeplessNights: 0 },
    ]);
    expect(w.state.writes[0]?.event.body.who).not.toContainEqual(
      expect.objectContaining({ sleep_save: expect.anything() }),
    );
  });

  test('are neither counted nor set back by a short rest or a long one that is interrupted', async () => {
    const w = asking();
    w.state.sleepless.set(ALDARA, 3);
    await w.apply(GM, apply({ kind: 'short' }));
    await w.apply(
      GM,
      apply({
        kind: 'long',
        interrupted: true,
        requestKey: 'f0000000-0000-4000-8000-000000000002',
      }),
    );
    expect(w.state.writes).toStrictEqual([]);
    expect(w.state.shorts).toHaveLength(2);
    expect(w.state.rolls).toStrictEqual([]);
  });
});

describe('a journey of nights without sleep at a table that asks a save', () => {
  test('raises the difficulty night after night, on the exhaustion the night before left', async () => {
    // Aldara: 2 levels. Night 0: DC 10, rolls 12 (passes). Night 1: DC 15, rolls 12 (fails). Night 2: DC 20 (fails).
    const w = asking(rolling(12, 12, 12, 12, 12, 12));
    expect(await w.apply(GM, apply({ days: 3 }))).toStrictEqual({ ok: true, day: 7 });
    expect(w.state.rolls.map(({ spec }) => spec)).toStrictEqual([
      '1d20-2',
      '1d20+2',
      '1d20-2',
      '1d20+2',
      '1d20-4',
      '1d20+0',
    ]);
    const [write] = w.state.writes;
    expect(write?.event.body).toStrictEqual({
      what: 'sleepless',
      day: 4,
      days: 3,
      who: [
        { name: 'Aldara', exhaustion: { from: 2, to: 4 } },
        { name: 'Bruno', exhaustion: { from: 0, to: 2 } },
      ],
    });
    expect(write?.wear).toStrictEqual([
      { characterId: ALDARA, sleeplessNights: 3 },
      { characterId: BRUNO, sleeplessNights: 3 },
    ]);
  });

  test('never takes the exhaustion of a character over what the rules allow', async () => {
    const w = asking({ roll: () => 1 });
    tire(w, 1, 3);
    const reply = await w.apply(GM, apply({ days: 2, confirmDeaths: true }));
    expect(reply).toStrictEqual({ ok: true, day: 6 });
    expect(w.state.writes[0]?.event.body.who).toMatchObject([
      { name: 'Aldara', exhaustion: { from: 2, to: 4 } },
      { name: 'Bruno', exhaustion: { from: 3, to: 5 } },
    ]);
  });
});

describe('a night without sleep that could kill', () => {
  test('is refused when somebody has 5 levels of exhaustion and could fail, and nothing is rolled', async () => {
    const w = asking();
    tire(w, 1, 5);
    expect(await w.apply(GM, apply())).toStrictEqual({ ok: false, error: 'would_die' });
    expect(w.state.rolls).toStrictEqual([]);
    expect(w.state.writes).toStrictEqual([]);
  });

  test('is not refused with 4 levels, which a failed save takes to 5', async () => {
    const w = asking(rolling(1, 1));
    tire(w, 1, 4);
    expect(await w.apply(GM, apply())).toStrictEqual({ ok: true, day: 5 });
    expect(w.state.writes[0]?.event.body.who).toMatchObject([
      { name: 'Aldara' },
      { name: 'Bruno', exhaustion: { from: 4, to: 5 } },
    ]);
  });

  test('is not refused when it asks no save: a long rest at level 5', async () => {
    const w = asking();
    tire(w, 1, 5);
    expect(await w.apply(GM, apply({ kind: 'long' }))).toStrictEqual({ ok: true, day: 5 });
  });

  test('is not refused at a table that does not ask the save', async () => {
    const w = world();
    tire(w, 1, 5);
    expect(await w.apply(GM, apply())).toStrictEqual({ ok: true, day: 5 });
  });

  test('kills who fails the save at level 5 when the game master accepts it, and ends there', async () => {
    const w = asking(rolling(15, 1));
    tire(w, 1, 5);
    expect(await w.apply(GM, apply({ days: 3, confirmDeaths: true }))).toStrictEqual({
      ok: true,
      day: 5,
    });
    const [write] = w.state.writes;
    expect(write?.event.body).not.toHaveProperty('days');
    expect(write?.event.body.who).toStrictEqual([
      { name: 'Aldara', sleep_save: { total: 15, dc: 10 } },
      {
        name: 'Bruno',
        exhaustion: { from: 5, to: 6 },
        sleep_save: { total: 1, dc: 10 },
        dies: true,
      },
    ]);
    expect(write?.sheets[1]).toMatchObject({ characterId: BRUNO, current: 0 });
    expect(write?.boards[0]?.tokens).toContainEqual({
      id: 'a0000000-0000-4000-8000-000000000002',
      exhaustion: 6,
      deathSuccesses: 0,
      deathFailures: 3,
      stable: false,
    });
  });

  test('lets live who passes the save at level 5', async () => {
    const w = asking(rolling(15, 10));
    tire(w, 1, 5);
    await w.apply(GM, apply({ confirmDeaths: true }));
    expect(w.state.writes[0]?.event.body.who).toStrictEqual([
      { name: 'Aldara', sleep_save: { total: 15, dc: 10 } },
      { name: 'Bruno', sleep_save: { total: 10, dc: 10 } },
    ]);
  });

  test('stops a journey the day before the night that could kill, and closes the days before', async () => {
    const w = asking({ roll: () => 1 });
    tire(w, 1, 3);
    expect(await w.apply(GM, apply({ days: 5 }))).toStrictEqual({ ok: true, day: 6 });
    expect(w.state.writes[0]?.event.body).toMatchObject({
      days: 2,
      who: [{ name: 'Aldara' }, { name: 'Bruno', exhaustion: { from: 3, to: 5 } }],
    });
  });

  test('tells who is at risk in the preview of the journey, and the day it stops', async () => {
    const w = asking();
    tire(w, 1, 3);
    const reply = await w.preview(GM, { ...asked, kind: 'sleepless', days: 5 });
    expect(reply.ok && reply.journey).toMatchObject({
      asked: 5,
      days: 5,
      stop: null,
      tired: [{ characterId: ALDARA }, { characterId: BRUNO }],
    });
  });
});

describe('a night without sleep and the food and water of the day', () => {
  test('settles the day of food first: the save sees the exhaustion that thirst left', async () => {
    const w = counting(rolling(12, 12, 12));
    const reply = await w.apply(GM, apply({ waterNear: false }));
    expect(reply).toStrictEqual({ ok: true, day: 5 });
    expect(w.state.rolls.map(({ spec, purpose }) => [spec, purpose])).toStrictEqual([
      ['1d20-4', 'Salvación contra el cansancio de una noche sin dormir'],
      ['1d20+0', 'Salvación contra el cansancio de una noche sin dormir'],
    ]);
  });

  test('adds the level of thirst and then the one of the failed save', async () => {
    const w = counting(rolling(1, 1));
    await w.apply(GM, apply({ waterNear: false }));
    const [write] = w.state.writes;
    expect(write?.event.body.who).toMatchObject([
      { name: 'Aldara', exhaustion: { from: 2, to: 4 } },
      { name: 'Bruno', exhaustion: { from: 0, to: 2 } },
    ]);
    expect(write?.wear[1]).toMatchObject({
      sleeplessNights: 1,
      needs: { thirstLevels: 1 },
    });
  });

  test('refuses a night that hunger alone would not make deadly, when the save could add the last level', async () => {
    const w = counting();
    tire(w, 1, 4);
    const body = apply({ waterNear: false });
    expect(await w.apply(GM, body)).toStrictEqual({ ok: false, error: 'would_die' });
    expect(w.state.rolls).toStrictEqual([]);
    expect(await w.apply(GM, { ...body, kind: 'long' })).toStrictEqual({ ok: true, day: 5 });
  });

  test('rolls no sleep save for who dies of thirst that night', async () => {
    const w = counting(rolling(4));
    tire(w, 1, 5);
    await w.apply(GM, apply({ waterNear: false, confirmDeaths: true }));
    expect(w.state.rolls).toHaveLength(1);
    expect(w.state.rolls[0]?.requestKey).toBe(await sleepKey(ALDARA, 0));
    expect(w.state.writes[0]?.event.body.who).toMatchObject([
      { name: 'Aldara' },
      { name: 'Bruno', dies: true },
    ]);
    expect(w.state.writes[0]?.event.body.who[1]).not.toHaveProperty('sleep_save');
  });

  test('is independent: the table may count food and not ask the save', async () => {
    const w = counting();
    w.state.sleepSaves = false;
    await w.apply(GM, apply({ waterNear: false }));
    expect(w.state.rolls).toStrictEqual([]);
    expect(w.state.writes[0]?.wear.every((entry) => entry.sleeplessNights === undefined)).toBe(
      true,
    );
  });

  test('is independent: the table may ask the save and not count food', async () => {
    const w = asking(rolling(12, 12));
    await w.apply(GM, apply({ waterNear: false }));
    expect(w.state.writes[0]?.wear.every(({ needs }) => needs === undefined)).toBe(true);
    expect(w.state.rolls).toHaveLength(2);
  });
});

/** What the preview says could happen to each one in the night, or undefined when it does not ask the save. */
const fates = (reply: Awaited<ReturnType<ReturnType<typeof world>['preview']>>) =>
  reply.ok && reply.sleep?.on ? reply.sleep.diners.map(({ fate }) => fate) : undefined;

describe('the preview of a night without sleep', () => {
  test('says that the table does not ask the save when it does not', async () => {
    const reply = await world().preview(GM, { ...asked, kind: 'sleepless' });
    expect(reply.ok && reply.sleep).toStrictEqual({ on: false });
  });

  test('says nothing for a profile that has no rules for it', async () => {
    const reply = await world({ needs: null }).preview(GM, asked);
    expect(reply.ok).toBe(true);
    expect(reply.ok && reply).not.toHaveProperty('sleep');
  });

  test('says the save each one will roll, by the nights it has gone through', async () => {
    const w = asking();
    w.state.sleepless.set(BRUNO, 2);
    const reply = await w.preview(GM, { ...asked, kind: 'sleepless' });
    expect(reply.ok && reply.sleep).toStrictEqual({
      on: true,
      diners: [
        { characterId: ALDARA, save: { abilityId: 'con', dc: 10 }, fate: 'survives' },
        { characterId: BRUNO, save: { abilityId: 'con', dc: 20 }, fate: 'survives' },
      ],
    });
    expect(w.state.rolls).toStrictEqual([]);
    expect(w.state.writes).toStrictEqual([]);
  });

  test('says no save for a long rest', async () => {
    const w = asking();
    tire(w, 1, 5);
    const reply = await w.preview(GM, { ...asked, kind: 'long' });
    expect(reply.ok && reply.sleep).toStrictEqual({
      on: true,
      diners: [
        { characterId: ALDARA, save: null, fate: 'survives' },
        { characterId: BRUNO, save: null, fate: 'survives' },
      ],
    });
  });

  test('says who could die of the save', async () => {
    const w = asking();
    tire(w, 1, 5);
    const reply = await w.preview(GM, { ...asked, kind: 'sleepless' });
    expect(fates(reply)).toStrictEqual(['survives', 'diesIfSaveFails']);
  });

  test('says who could die of the save and the thirst together, which food alone does not say', async () => {
    const w = counting();
    tire(w, 1, 4);
    const reply = await w.preview(GM, { ...asked, kind: 'sleepless', waterNear: false });
    expect(fates(reply)).toStrictEqual(['survives', 'diesIfSaveFails']);
    expect(reply.ok && reply.needs?.mode === 'count' && reply.needs.diners[1]?.fate).toBe(
      'survives',
    );
  });

  test('says that thirst alone kills', async () => {
    const w = counting();
    tire(w, 1, 5);
    const reply = await w.preview(GM, { ...asked, kind: 'long', waterNear: false });
    expect(fates(reply)).toStrictEqual(['survives', 'dies']);
  });

  test('goes on saying what the day of food and water is when the save is not asked', async () => {
    const w = counting();
    w.state.sleepSaves = false;
    const reply = await w.preview(GM, { ...asked, kind: 'long' });
    expect(reply.ok && reply.needs?.mode).toBe('count');
    expect(reply.ok && reply.sleep).toStrictEqual({ on: false });
  });
});

describe('asking the save of the nights without sleep', () => {
  test('is begun by the game master, and said', async () => {
    const w = world();
    expect(await w.sleep(GM, { ...asked, on: true })).toStrictEqual({ ok: true, on: true });
    expect(await w.sleep(GM, { ...asked, on: false })).toStrictEqual({ ok: true, on: false });
    expect(w.state.sleeps).toStrictEqual([true, false]);
  });

  test('is refused to a player, a stranger and what is not a request', async () => {
    const w = world();
    expect(await w.sleep(ANA, { ...asked, on: true })).toStrictEqual({
      ok: false,
      error: 'forbidden',
    });
    expect(await w.sleep('stranger', { ...asked, on: true })).toStrictEqual({
      ok: false,
      error: 'campaign_not_found',
    });
    expect(await w.sleep(GM, asked)).toStrictEqual({ ok: false, error: 'invalid_request' });
    expect(w.state.sleeps).toStrictEqual([]);
  });

  test('is unavailable for a campaign or a profile that has no rules for it', async () => {
    const none = world();
    none.state.campaign = null;
    const unavailable = { ok: false, error: 'unavailable' };
    expect(await none.sleep(GM, { ...asked, on: true })).toStrictEqual(unavailable);
    expect(await world({ needs: null }).sleep(GM, { ...asked, on: true })).toStrictEqual(
      unavailable,
    );
    expect(await world({ policy: null }).sleep(GM, { ...asked, on: true })).toStrictEqual(
      unavailable,
    );
  });
});
