import { describe, expect, test } from 'vitest';
import { webCryptoSha256 } from '../../../src/application/dice/verifyCommitment';
import type { RestPolicy } from '../../../src/domain/mechanics/RestPolicy';
import { srdRest } from '../../../src/domain/mechanics/srd/srdRest';
import { idsFromKey } from '../../../src/server/combat/uuidFromKey';
import type { NeedsWear, RestBoard } from '../../../src/server/rest/ports';
import { ALDARA, BRUNO, CAMPAIGN, CLARA, characterToken, GM, KEY, sheet } from './restFixtures';
import { world } from './restWorld';

const asked = { campaignId: CAMPAIGN };
const apply = (extra: object = {}) => ({ campaignId: CAMPAIGN, requestKey: KEY, day: 4, ...extra });
const keyOf = (characterId: string, night: number, suffix = '') =>
  idsFromKey(webCryptoSha256, `${KEY}:${characterId}:${night}${suffix}`)();

const house: RestPolicy = {
  ...srdRest,
  longRestRoll: () => '1d10',
  afterLongRest: (sleeper, rolled) => ({
    ...sleeper,
    hitPoints: sleeper.hitPoints + (rolled ?? 0),
  }),
};

const worn = (overrides: Partial<NeedsWear> = {}): NeedsWear => ({
  daysWithoutFood: 0,
  hungerLevels: 0,
  thirstLevels: 0,
  emptyWaterskins: 0,
  ...overrides,
});

/** A table that counts: Aldara carries three rations and two waterskins, Bruno nothing. */
function counting(options: Parameters<typeof world>[0] = {}) {
  const w = world(options);
  w.state.needsMode = 'count';
  w.state.sheets.set(
    ALDARA,
    sheet({ updatedAt: 'stamp-a', items: { rations: 3, waterskin: 2, rope: 1 } }),
  );
  return w;
}

/** Gives a token of the table that many levels of exhaustion. */
const tire = (
  w: ReturnType<typeof counting>,
  boardIndex: number,
  tokenIndex: number,
  level: number,
) => {
  const found = w.state.boards[boardIndex] as RestBoard;
  w.state.boards[boardIndex] = {
    ...found,
    tokens: found.tokens.map((token, at) =>
      at === tokenIndex ? { ...token, exhaustion: level } : token,
    ),
  };
};

/** Puts Clara on the first board: stable at 0 hit points, so a long rest only gets her up. */
function withClara(w: ReturnType<typeof counting>) {
  const [first] = w.state.boards as [RestBoard];
  w.state.boards[0] = {
    ...first,
    tokens: [
      ...first.tokens,
      characterToken(4, CLARA, {
        label: 'Clara',
        conditions: ['unconscious'],
        deathSaves: { successes: 0, failures: 0, stable: true },
      }),
    ],
  };
  w.state.sheets.set(CLARA, sheet({ updatedAt: 'stamp-c', hitPoints: 0, temporaryHitPoints: 0 }));
}

describe('a journey of several days', () => {
  test('closes every night in one write, one line, and moves the day by all of them', async () => {
    const w = counting();
    expect(await w.apply(GM, apply({ days: 3 }))).toStrictEqual({ ok: true, day: 7 });
    expect(w.state.writes).toHaveLength(1);
    const [write] = w.state.writes;
    expect(write?.day).toBe(4);
    expect(write?.event.body).toStrictEqual({
      what: 'long',
      day: 4,
      days: 3,
      who: [{ name: 'Aldara', hp: 15, exhaustion: { from: 2, to: 0 } }, { name: 'Bruno' }],
      needs: { rations: 3, water_near: true },
    });
  });

  test('has hunger tell on the fifth day without food, and no sooner', async () => {
    const w = counting();
    w.state.sheets.set(ALDARA, sheet({ updatedAt: 'stamp-a', items: {} }));
    await w.apply(GM, apply({ days: 4 }));
    expect(w.state.writes[0]?.wear[1]?.needs).toStrictEqual(worn({ daysWithoutFood: 4 }));
    expect(w.state.writes[0]?.event.body.who).toMatchObject([
      { exhaustion: { from: 2, to: 0 } },
      { name: 'Bruno' },
    ]);
    const more = counting();
    more.state.sheets.set(ALDARA, sheet({ updatedAt: 'stamp-a', items: {} }));
    more.state.wear.set(BRUNO, worn({ daysWithoutFood: 1 }));
    await more.apply(GM, apply({ days: 4 }));
    expect(more.state.writes[0]?.wear[1]?.needs).toStrictEqual(
      worn({ daysWithoutFood: 5, hungerLevels: 1 }),
    );
    expect(more.state.writes[0]?.boards[0]?.tokens).toContainEqual({
      id: 'a0000000-0000-4000-8000-000000000002',
      exhaustion: 1,
    });
  });

  test('has the place hold for the whole journey, and what was corrected for the first day only', async () => {
    const w = counting();
    await w.apply(
      GM,
      apply({ days: 2, corrections: { [ALDARA]: { food: 'none' } }, foodHere: false }),
    );
    expect(w.state.writes[0]?.wear[0]?.needs?.daysWithoutFood).toBe(0);
    const here = counting();
    await here.apply(GM, apply({ days: 3, foodHere: true }));
    expect(here.state.writes[0]?.sheets.some(({ take }) => take !== undefined)).toBe(false);
    expect(here.state.writes[0]?.event.body.needs).toStrictEqual({
      rations: 0,
      food_here: true,
      water_near: true,
    });
  });

  test('rolls the dice of each night of each person under a key of their own, and the same ones again', async () => {
    const w = counting({ policy: house });
    await w.apply(GM, apply({ days: 2 }));
    const keys = w.state.rolls.map(({ requestKey }) => requestKey);
    expect(keys).toStrictEqual([
      await keyOf(ALDARA, 0),
      await keyOf(BRUNO, 0),
      await keyOf(ALDARA, 1),
      await keyOf(BRUNO, 1),
    ]);
    expect(new Set(keys).size).toBe(4);
    expect(w.state.rolls.every(({ purpose }) => purpose === 'Descanso largo')).toBe(true);
    const again = counting({ policy: house });
    again.state.applies.push({ applied: false, reason: 'stale' });
    await again.apply(GM, apply({ days: 2 }));
    expect(again.state.rolls.map(({ requestKey }) => requestKey)).toStrictEqual([...keys, ...keys]);
  });

  test('gets up who was stable on the first night only, and rests them after', async () => {
    const one = counting();
    withClara(one);
    await one.apply(GM, apply({ days: 1 }));
    expect(
      one.state.writes[0]?.sheets.find(({ characterId }) => characterId === CLARA),
    ).toMatchObject({ current: 1 });
    expect(one.state.writes[0]?.recovered).not.toContain(CLARA);
    expect(one.state.writes[0]?.recovered).toContain(ALDARA);
    const w = counting();
    withClara(w);
    await w.apply(GM, apply({ days: 2 }));
    const [write] = w.state.writes;
    expect(write?.recovered).toContain(CLARA);
    expect(write?.sheets.find(({ characterId }) => characterId === CLARA)).toMatchObject({
      current: 20,
    });
    expect(write?.boards[0]?.tokens).toContainEqual({
      id: 'a0000000-0000-4000-8000-000000000004',
      deathSuccesses: 0,
      deathFailures: 0,
      stable: false,
      conditions: [],
    });
    expect(write?.event.body.who).toContainEqual({ name: 'Clara', hp: 20 });
  });

  test('leaves down for the next night who a night did not get up', async () => {
    const seen: string[] = [];
    const w = counting({
      policy: {
        ...srdRest,
        longRestRoll: (sleeper) => {
          seen.push(sleeper.status);
          return null;
        },
        afterLongRest: (sleeper) => sleeper,
      },
    });
    withClara(w);
    await w.apply(GM, apply({ days: 2 }));
    expect(seen).toStrictEqual(['up', 'up', 'stable', 'up', 'up', 'stable']);
  });
});

describe('a night without sleep', () => {
  test('closes the day and recovers nothing', async () => {
    const w = world();
    expect(await w.apply(GM, apply({ kind: 'sleepless' }))).toStrictEqual({ ok: true, day: 5 });
    const [write] = w.state.writes;
    expect(write?.sheets).toStrictEqual([
      { characterId: ALDARA, updatedAt: 'stamp-a' },
      { characterId: BRUNO, updatedAt: 'stamp-b' },
    ]);
    expect(write?.boards.map(({ tokens }) => tokens)).toStrictEqual([
      [],
      [{ id: 'a0000000-0000-4000-8000-000000000003', exhaustion: 2 }],
    ]);
    expect(write?.wear).toStrictEqual([]);
    expect(write?.event.body).toStrictEqual({
      what: 'sleepless',
      day: 4,
      who: [{ name: 'Aldara' }, { name: 'Bruno' }],
    });
  });
});

describe('a journey that could kill', () => {
  /** Bruno has four levels of exhaustion and no water: a night without sleep adds one, and the second kills. */
  const thirsty = () => {
    const w = counting();
    tire(w, 0, 1, 4);
    return w;
  };
  const trip = { kind: 'sleepless', days: 5, waterNear: false };

  test('stops the day before somebody could die, and closes the days before', async () => {
    const w = thirsty();
    expect(await w.apply(GM, apply(trip))).toStrictEqual({ ok: true, day: 5 });
    expect(w.state.writes).toHaveLength(1);
    expect(w.state.writes[0]?.event.body).not.toHaveProperty('days');
    expect(w.state.writes[0]?.wear[1]?.needs).toMatchObject({ thirstLevels: 1 });
    expect(w.state.writes[0]?.event.body.who.some((line) => line.dies === true)).toBe(false);
  });

  test('goes through the night that kills, and ends there, when the game master accepts it', async () => {
    const w = thirsty();
    expect(await w.apply(GM, apply({ ...trip, confirmDeaths: true }))).toStrictEqual({
      ok: true,
      day: 6,
    });
    expect(w.state.writes[0]?.event.body).toMatchObject({
      days: 2,
      who: [{ name: 'Aldara' }, { name: 'Bruno', dies: true }],
    });
  });
});

describe('the preview of a journey', () => {
  test('says nothing of a journey for a single night', async () => {
    const reply = await counting().preview(GM, asked);
    expect(reply.ok && 'journey' in reply).toBe(false);
  });

  test('says the days, the rations that go and from whom, what is lacking and from which day', async () => {
    const reply = await counting().preview(GM, { ...asked, days: 3 });
    expect(reply.ok && reply.journey).toStrictEqual({
      asked: 3,
      days: 3,
      stop: null,
      rations: [{ fromId: ALDARA, count: 3 }],
      missing: { rations: 3, waterskins: 0, from: 5 },
      tired: [],
    });
  });

  test('says nothing is lacking when nothing is, and the waterskins that are', async () => {
    const full = counting();
    full.state.sheets.set(ALDARA, sheet({ updatedAt: 'stamp-a', items: { rations: 9 } }));
    const reply = await full.preview(GM, { ...asked, days: 2, foodHere: true });
    expect(reply.ok && reply.journey).toMatchObject({
      rations: [],
      missing: { rations: 0, waterskins: 0, from: null },
    });
    const dry = await counting().preview(GM, { ...asked, days: 2, waterNear: false });
    expect(dry.ok && dry.journey?.missing).toStrictEqual({ rations: 1, waterskins: 6, from: 4 });
  });

  test('says where the journey stops: the day, and who could die in it', async () => {
    const w = counting();
    tire(w, 0, 1, 4);
    const reply = await w.preview(GM, { ...asked, days: 5, kind: 'sleepless', waterNear: false });
    expect(reply.ok && reply.journey).toMatchObject({
      asked: 5,
      days: 1,
      stop: { day: 5, characterIds: [BRUNO] },
    });
    expect(reply.ok && reply.members[1]?.exhaustion).toStrictEqual({ from: 4, to: 5 });
  });

  test('lets every save pass and rolls no dice, even where the rules ask for them', async () => {
    const w = counting({ policy: house });
    const reply = await w.preview(GM, {
      ...asked,
      days: 2,
      corrections: { [BRUNO]: { food: 'little' } },
    });
    expect(reply.ok && reply.members[1]?.exhaustion).toStrictEqual({ from: 0, to: 0 });
    expect(reply.ok && reply.members[0]?.hitPoints).toStrictEqual({ from: 5, to: 5, max: 20 });
    expect(reply.ok && reply.members[0]?.dice).toBe('1d10');
    expect(reply.ok && reply.journey?.days).toBe(2);
    expect(w.state.rolls).toStrictEqual([]);
  });

  test('is not told in a short rest what a day without water does', async () => {
    const reply = await counting().preview(GM, { ...asked, kind: 'short', waterNear: false });
    expect(reply.ok && reply.members[1]?.exhaustion).toStrictEqual({ from: 0, to: 0 });
  });

  test('says no rations for a profile that has no rules for them', async () => {
    const reply = await counting({ needs: null }).preview(GM, { ...asked, days: 2 });
    expect(reply.ok && reply.journey).toMatchObject({ days: 2, rations: [] });
  });
});
