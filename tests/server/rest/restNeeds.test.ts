import { describe, expect, test } from 'vitest';
import { webCryptoSha256 } from '../../../src/application/dice/verifyCommitment';
import { idsFromKey } from '../../../src/server/combat/uuidFromKey';
import type { NeedsWear, RestBoard } from '../../../src/server/rest/ports';
import { ALDARA, ANA, BRUNO, CAMPAIGN, GM, KEY, sheet } from './restFixtures';
import { OWNER, world } from './restWorld';

const asked = { campaignId: CAMPAIGN };
const apply = (extra: object = {}) => ({ campaignId: CAMPAIGN, requestKey: KEY, day: 4, ...extra });
const needKey = (characterId: string) =>
  idsFromKey(webCryptoSha256, `${KEY}:${characterId}:0:need`)();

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

const diner = (reply: Awaited<ReturnType<ReturnType<typeof world>['preview']>>, id: string) =>
  reply.ok && reply.needs?.mode === 'count'
    ? reply.needs.diners.find(({ characterId }) => characterId === id)
    : undefined;

describe('the preview of a day of food and water', () => {
  test('says nothing when the profile has no rules for them', async () => {
    const w = counting({ needs: null });
    const reply = await w.preview(GM, asked);
    expect(reply.ok && 'needs' in reply).toBe(false);
  });

  test('does not ask what hunger and thirst hold of the characters when the table does not count', async () => {
    const w = counting();
    w.state.needsMode = 'off';
    w.store.wear = async () => {
      throw new Error('nothing to read');
    };
    expect(await w.preview(GM, asked)).toMatchObject({ ok: true, needs: { mode: 'off' } });
  });

  test('says who eats from whose rations, who drinks and what is left to be done, with the water near', async () => {
    const reply = await counting().preview(GM, asked);
    expect(reply.ok && reply.needs).toStrictEqual({
      mode: 'count',
      foodHere: false,
      waterNear: true,
      missing: { rations: 0, waterskins: 0 },
      diners: [
        {
          characterId: ALDARA,
          food: 'all',
          water: 'all',
          rations: [{ fromId: ALDARA, count: 1 }],
          waterskins: 0,
          save: null,
          fate: 'survives',
          exhaustion: { passed: 1, failed: 1 },
        },
        {
          characterId: BRUNO,
          food: 'all',
          water: 'all',
          rations: [{ fromId: ALDARA, count: 1 }],
          waterskins: 0,
          save: null,
          fate: 'survives',
          exhaustion: { passed: 0, failed: 0 },
        },
      ],
    });
  });

  test('says what is missing when nobody has food or water that the place does not give', async () => {
    const w = counting();
    w.state.sheets.set(ALDARA, sheet({ items: {} }));
    const reply = await w.preview(GM, { ...asked, waterNear: false });
    expect(reply.ok && reply.needs?.mode === 'count' && reply.needs.missing).toStrictEqual({
      rations: 2,
      waterskins: 4,
    });
    expect(diner(reply, ALDARA)).toMatchObject({ food: 'none', water: 'none' });
  });

  test('is told the place gives food, which nobody has to carry', async () => {
    const w = counting();
    w.state.sheets.set(ALDARA, sheet({ items: {} }));
    const reply = await w.preview(GM, { ...asked, foodHere: true });
    expect(reply.ok && reply.needs?.mode === 'count' && reply.needs.foodHere).toBe(true);
    expect(diner(reply, BRUNO)).toMatchObject({ food: 'all', rations: [] });
  });
});

describe('ending a day that counts food and water', () => {
  test('takes the rations of whoever ate them and writes what each is left with, in a line that says it', async () => {
    const w = counting();
    expect(await w.apply(GM, apply())).toStrictEqual({ ok: true, day: 5 });
    const [write] = w.state.writes;
    expect(write?.sheets).toStrictEqual([
      {
        characterId: ALDARA,
        updatedAt: 'stamp-a',
        take: { rations: 2 },
        current: 20,
        temporary: 0,
      },
      { characterId: BRUNO, updatedAt: 'stamp-b' },
    ]);
    expect(write?.wear).toStrictEqual([
      { characterId: ALDARA, spentHitDice: {}, needs: worn() },
      { characterId: BRUNO, needs: worn() },
    ]);
    expect(write?.event.body).toStrictEqual({
      what: 'long',
      day: 4,
      who: [
        {
          name: 'Aldara',
          hp: 15,
          exhaustion: { from: 2, to: 1 },
          food: 'all',
          water: 'all',
        },
        { name: 'Bruno', food: 'all', water: 'all' },
      ],
      needs: { rations: 2, water_near: true },
    });
    expect(w.state.rolls).toStrictEqual([]);
  });

  test('rolls the save of whoever ate too little, under a key of its own, with the bonus of the sheet less the exhaustion', async () => {
    const w = counting({ roll: () => 10 });
    w.state.wear.set(ALDARA, worn());
    expect(
      await w.apply(
        GM,
        apply({ corrections: { [ALDARA]: { food: 'little' }, [BRUNO]: { food: 'little' } } }),
      ),
    ).toStrictEqual({ ok: true, day: 5 });
    expect(w.state.rolls).toStrictEqual([
      {
        campaignId: CAMPAIGN,
        rollerId: OWNER,
        requestKey: await needKey(ALDARA),
        spec: '1d20-2',
        purpose: 'Salvación contra el hambre',
        visibility: 'public',
      },
      {
        campaignId: CAMPAIGN,
        rollerId: OWNER,
        requestKey: await needKey(BRUNO),
        spec: '1d20+2',
        purpose: 'Salvación contra el hambre',
        visibility: 'public',
      },
    ]);
    expect(w.state.writes[0]?.event.body.who).toMatchObject([
      { save: { total: 10, dc: 10 } },
      { save: { total: 10, dc: 10 } },
    ]);
    expect(w.state.writes[0]?.wear.map(({ needs }) => needs?.hungerLevels)).toStrictEqual([0, 0]);
  });

  test('is not made when the save cannot be rolled', async () => {
    const w = counting({ roll: () => 'fail' });
    expect(
      await w.apply(GM, apply({ corrections: { [BRUNO]: { food: 'little' } } })),
    ).toStrictEqual({ ok: false, error: 'rate_limited' });
    expect(w.state.writes).toStrictEqual([]);
  });
});

describe('a day that could kill', () => {
  const starving = () => {
    const w = counting();
    w.state.wear.set(BRUNO, worn({ daysWithoutFood: 4 }));
    tire(w, 0, 1, 5);
    return w;
  };
  const nothing = { corrections: { [BRUNO]: { food: 'none' } } };

  test('is refused with nothing rolled or written until the game master accepts it', async () => {
    const w = starving();
    expect(await w.apply(GM, apply(nothing))).toStrictEqual({ ok: false, error: 'would_die' });
    expect(w.state.writes).toStrictEqual([]);
    expect(w.state.rolls).toStrictEqual([]);
  });

  test('kills who hunger kills once the game master accepts it, without resting them', async () => {
    const w = starving();
    expect(await w.apply(GM, apply({ ...nothing, confirmDeaths: true }))).toStrictEqual({
      ok: true,
      day: 5,
    });
    const [write] = w.state.writes;
    expect(write?.boards[0]?.tokens).toContainEqual({
      id: 'a0000000-0000-4000-8000-000000000002',
      exhaustion: 6,
      deathSuccesses: 0,
      deathFailures: 3,
      stable: false,
    });
    expect(write?.sheets[1]).toStrictEqual({
      characterId: BRUNO,
      updatedAt: 'stamp-b',
      current: 0,
    });
    expect(write?.event.body.who[1]).toStrictEqual({
      name: 'Bruno',
      exhaustion: { from: 5, to: 6 },
      food: 'none',
      water: 'all',
      dies: true,
    });
  });
});

describe('what a person is told of what their character carries', () => {
  const asking = (characterId: string) => ({ ...asked, characterId });

  test('is what it carries and what hunger and thirst hold of it, for who plays it and for the game master', async () => {
    const w = counting();
    w.state.wear.set(ALDARA, worn({ hungerLevels: 1, emptyWaterskins: 1, daysWithoutFood: 2 }));
    const expected = {
      rations: 3,
      waterskins: { full: 1, total: 2 },
      daysWithoutFood: 2,
      hungerLevels: 1,
      thirstLevels: 0,
    };
    const own = await w.view(GM, asking(ALDARA));
    expect(own.ok && own.short?.needs).toStrictEqual(expected);
    w.state.sheets.set(BRUNO, sheet({ updatedAt: 'stamp-b', items: { rations: 1 } }));
    const bruno = await w.view(ANA, asking(BRUNO));
    expect(bruno.ok && bruno.short?.needs).toMatchObject({ rations: 1 });
  });

  test('is not told to somebody else', async () => {
    const reply = await counting().view(ANA, asking(ALDARA));
    expect(reply).toStrictEqual({ ok: true, day: 4 });
  });

  test('is not told when the table does not count them, or the profile has no rules', async () => {
    const off = counting();
    off.state.needsMode = 'off';
    const reply = await off.view(GM, asking(ALDARA));
    expect(reply.ok && reply.short).not.toHaveProperty('needs');
    const none = counting({ needs: null });
    const other = await none.view(GM, asking(ALDARA));
    expect(other.ok && other.short).not.toHaveProperty('needs');
  });
});

describe('counting food and water', () => {
  test('is begun by the game master, and said', async () => {
    const w = world();
    expect(await w.needs(GM, { ...asked, mode: 'count' })).toStrictEqual({
      ok: true,
      mode: 'count',
    });
    expect(await w.needs(GM, { ...asked, mode: 'off' })).toStrictEqual({ ok: true, mode: 'off' });
    expect(w.state.modes).toStrictEqual(['count', 'off']);
  });

  test('is refused to a player, a stranger and what is not a request', async () => {
    const w = world();
    expect(await w.needs(ANA, { ...asked, mode: 'count' })).toStrictEqual({
      ok: false,
      error: 'forbidden',
    });
    expect(await w.needs('stranger', { ...asked, mode: 'count' })).toStrictEqual({
      ok: false,
      error: 'campaign_not_found',
    });
    expect(await w.needs(GM, asked)).toStrictEqual({ ok: false, error: 'invalid_request' });
    expect(w.state.modes).toStrictEqual([]);
  });

  test('is unavailable for a campaign or a profile that has no rules for it', async () => {
    const none = world();
    none.state.campaign = null;
    expect(await none.needs(GM, { ...asked, mode: 'count' })).toStrictEqual({
      ok: false,
      error: 'unavailable',
    });
    expect(await world({ needs: null }).needs(GM, { ...asked, mode: 'count' })).toStrictEqual({
      ok: false,
      error: 'unavailable',
    });
    expect(await world({ policy: null }).needs(GM, { ...asked, mode: 'count' })).toStrictEqual({
      ok: false,
      error: 'unavailable',
    });
  });
});
