import { describe, expect, test } from 'vitest';
import { webCryptoSha256 } from '../../../src/application/dice/verifyCommitment';
import type { RestPolicy } from '../../../src/domain/mechanics/RestPolicy';
import { srdRest } from '../../../src/domain/mechanics/srd/srdRest';
import { idsFromKey } from '../../../src/server/combat/uuidFromKey';
import {
  ALDARA,
  ANA,
  BOARD_A,
  BOARD_B,
  BRUNO,
  CAMPAIGN,
  CLARA,
  characterToken,
  GM,
  KEY,
  sheet,
} from './restFixtures';
import { OWNER, world } from './restWorld';

const lineKey = () => idsFromKey(webCryptoSha256, KEY)();
const asked = { campaignId: CAMPAIGN };
const apply = (extra: object = {}) => ({ campaignId: CAMPAIGN, requestKey: KEY, day: 4, ...extra });

/** A house that heals 1d10 and nothing else, which the server has never heard of. */
const house: RestPolicy = {
  ...srdRest,
  longRestRoll: () => '1d10',
  afterLongRest: (sleeper, rolled) => ({
    ...srdRest.afterLongRest(sleeper, null),
    hitPoints: Math.min(sleeper.maxHitPoints, sleeper.hitPoints + (rolled ?? 0)),
  }),
};

describe('the day of a table', () => {
  test('is told to anyone at the table', async () => {
    const w = world();
    expect(await w.view(GM, asked)).toStrictEqual({ ok: true, day: 4 });
    expect(await w.view(ANA, asked)).toStrictEqual({ ok: true, day: 4 });
    expect(w.state.daysAsked).toStrictEqual([CAMPAIGN, CAMPAIGN]);
    expect(w.state.reads).toBe(0);
  });

  test('is not told to a stranger or to what is not a request', async () => {
    const w = world();
    expect(await w.view('stranger', asked)).toStrictEqual({
      ok: false,
      error: 'campaign_not_found',
    });
    expect(await w.view(GM, {})).toStrictEqual({ ok: false, error: 'invalid_request' });
    expect(w.state.daysAsked).toStrictEqual([]);
  });
});

describe('the preview of a rest', () => {
  test('refuses what is not a request, a stranger and a player, as the other functions do', async () => {
    const w = world();
    expect(await w.preview(GM, {})).toStrictEqual({ ok: false, error: 'invalid_request' });
    expect(await w.preview('stranger', asked)).toStrictEqual({
      ok: false,
      error: 'campaign_not_found',
    });
    expect(await w.preview(ANA, asked)).toStrictEqual({ ok: false, error: 'forbidden' });
  });

  test('is unavailable for a campaign or a profile the server does not know', async () => {
    const none = world();
    none.state.campaign = null;
    expect(await none.preview(GM, asked)).toStrictEqual({ ok: false, error: 'unavailable' });
    expect(await world({ policy: null }).preview(GM, asked)).toStrictEqual({
      ok: false,
      error: 'unavailable',
    });
  });

  test('says a combat is on before anything else', async () => {
    const w = world();
    w.state.combat = true;
    expect(await w.preview(GM, asked)).toStrictEqual({ ok: false, error: 'combat_running' });
    expect(w.state.reads).toBe(0);
  });

  test('says what each character of the table would recover, and writes and rolls nothing', async () => {
    const w = world();
    expect(await w.preview(GM, asked)).toStrictEqual({
      ok: true,
      day: 4,
      members: [
        {
          characterId: ALDARA,
          name: 'Aldara',
          kind: 'rests',
          chosen: true,
          hitPoints: { from: 5, to: 20, max: 20 },
          temporaryHitPoints: { from: 3, to: 0 },
          exhaustion: { from: 2, to: 1 },
          dice: null,
        },
        {
          characterId: BRUNO,
          name: 'Bruno',
          kind: 'rests',
          chosen: true,
          hitPoints: { from: 20, to: 20, max: 20 },
          temporaryHitPoints: { from: 0, to: 0 },
          exhaustion: { from: 0, to: 0 },
          dice: null,
        },
      ],
    });
    expect(w.state.writes).toStrictEqual([]);
    expect(w.state.rolls).toStrictEqual([]);
  });

  test('marks who is chosen when the request names them', async () => {
    const w = world();
    const reply = await w.preview(GM, { ...asked, characterIds: [BRUNO] });
    expect(reply.ok && reply.members.map(({ chosen }) => chosen)).toStrictEqual([false, true]);
  });

  test('refuses to choose somebody who is not at the table', async () => {
    expect(await world().preview(GM, { ...asked, characterIds: [CLARA] })).toStrictEqual({
      ok: false,
      error: 'invalid_target',
    });
  });

  test('says who cannot be helped and who is dying, and chooses those that can', async () => {
    const w = world();
    w.state.boards = [
      {
        id: BOARD_A,
        version: 7,
        tokens: [
          characterToken(1, ALDARA, { label: 'Aldara' }),
          characterToken(2, BRUNO, {
            label: 'Bruno',
            deathSaves: { successes: 0, failures: 3, stable: false },
          }),
          characterToken(3, CLARA, { label: 'Clara' }),
        ],
      },
    ];
    w.state.sheets.set(ALDARA, sheet({ hitPoints: 0 }));
    w.state.sheets.set(BRUNO, sheet({ hitPoints: 0 }));
    const reply = await w.preview(GM, asked);
    expect(reply.ok && reply.members.map(({ kind, chosen }) => [kind, chosen])).toStrictEqual([
      ['refused', true],
      ['out', false],
      ['unreadable', false],
    ]);
    expect(reply.ok && reply.members[2]).toStrictEqual({
      characterId: CLARA,
      name: 'Clara',
      kind: 'unreadable',
      chosen: false,
      hitPoints: null,
      temporaryHitPoints: null,
      exhaustion: null,
      dice: null,
    });
  });

  test('tells the dice a house rest would roll, without rolling them', async () => {
    const w = world({ policy: house });
    const reply = await w.preview(GM, asked);
    expect(
      reply.ok && reply.members.map(({ dice, hitPoints }) => [dice, hitPoints?.to]),
    ).toStrictEqual([
      ['1d10', 5],
      ['1d10', 20],
    ]);
    expect(w.state.rolls).toStrictEqual([]);
  });
});

describe('ending the day with a long rest', () => {
  test('refuses what is not a request, a stranger and a player, and writes nothing', async () => {
    const w = world();
    expect(await w.apply(GM, { campaignId: CAMPAIGN })).toStrictEqual({
      ok: false,
      error: 'invalid_request',
    });
    expect(await w.apply('stranger', apply())).toStrictEqual({
      ok: false,
      error: 'campaign_not_found',
    });
    expect(await w.apply(ANA, apply())).toStrictEqual({ ok: false, error: 'forbidden' });
    expect(w.state.writes).toStrictEqual([]);
    expect(w.state.reads).toBe(0);
  });

  test('is unavailable for a campaign or a profile the server does not know', async () => {
    const none = world();
    none.state.campaign = null;
    expect(await none.apply(GM, apply())).toStrictEqual({ ok: false, error: 'unavailable' });
    expect(await world({ policy: null }).apply(GM, apply())).toStrictEqual({
      ok: false,
      error: 'unavailable',
    });
  });

  test('writes the rest of everyone at once, under the key of the line and as the person who ends the day', async () => {
    const w = world();
    expect(await w.apply(GM, apply())).toStrictEqual({ ok: true, day: 5 });
    expect(w.state.writes).toStrictEqual([
      {
        campaignId: CAMPAIGN,
        requestKey: await lineKey(),
        day: 4,
        boards: [
          {
            id: BOARD_A,
            version: 7,
            tokens: [{ id: 'a0000000-0000-4000-8000-000000000001', exhaustion: 1 }],
          },
          {
            id: BOARD_B,
            version: 3,
            tokens: [{ id: 'a0000000-0000-4000-8000-000000000003', exhaustion: 1 }],
          },
        ],
        sheets: [
          { characterId: ALDARA, updatedAt: 'stamp-a', current: 20, temporary: 0 },
          { characterId: BRUNO, updatedAt: 'stamp-b' },
        ],
        wear: [{ characterId: ALDARA, spentHitDice: {} }],
        event: {
          actor: { kind: 'person', userId: GM },
          body: {
            what: 'long',
            day: 4,
            who: [{ name: 'Aldara', hp: 15, exhaustion: { from: 2, to: 1 } }, { name: 'Bruno' }],
          },
        },
      },
    ]);
    expect(w.state.rolls).toStrictEqual([]);
  });

  test('rests only who is chosen, and still ends the day', async () => {
    const w = world();
    expect(await w.apply(GM, apply({ characterIds: [BRUNO] }))).toStrictEqual({ ok: true, day: 5 });
    const [write] = w.state.writes;
    expect(write?.sheets).toStrictEqual([{ characterId: BRUNO, updatedAt: 'stamp-b' }]);
    expect(write?.wear).toStrictEqual([]);
    expect(write?.boards.map(({ tokens }) => tokens)).toStrictEqual([[], []]);
    expect(write?.event.body.who).toStrictEqual([{ name: 'Bruno' }]);
  });

  test('is done once: with the key in the record it says so and writes nothing', async () => {
    const w = world();
    w.state.done.add(await lineKey());
    w.state.dayNumber = 5;
    expect(await w.apply(GM, apply())).toStrictEqual({ ok: true, day: 5, replayed: true });
    expect(w.state.writes).toStrictEqual([]);
    expect(w.state.reads).toBe(0);
  });

  test('is not made for a day that is not the one the person saw', async () => {
    const w = world();
    expect(await w.apply(GM, apply({ day: 3 }))).toStrictEqual({ ok: false, error: 'day_moved' });
    expect(await w.apply(GM, apply({ day: 5 }))).toStrictEqual({ ok: false, error: 'day_moved' });
    expect(w.state.writes).toStrictEqual([]);
  });

  test('is not made with a combat on', async () => {
    const w = world();
    w.state.combat = true;
    expect(await w.apply(GM, apply())).toStrictEqual({ ok: false, error: 'combat_running' });
    expect(w.state.writes).toStrictEqual([]);
  });

  test('is not made for somebody who is not at the table, is dead or cannot be read', async () => {
    const w = world();
    expect(await w.apply(GM, apply({ characterIds: [CLARA] }))).toStrictEqual({
      ok: false,
      error: 'invalid_target',
    });
    expect(w.state.writes).toStrictEqual([]);
  });

  test('is not made for nobody', async () => {
    const w = world();
    w.state.boards = [{ id: BOARD_A, version: 7, tokens: [] }];
    expect(await w.apply(GM, apply())).toStrictEqual({ ok: false, error: 'nobody_to_rest' });
  });

  test('waits for whoever is dying, unless they are left out', async () => {
    const w = world();
    w.state.sheets.set(ALDARA, sheet({ hitPoints: 0, updatedAt: 'stamp-a' }));
    expect(await w.apply(GM, apply())).toStrictEqual({ ok: false, error: 'someone_is_dying' });
    expect(await w.apply(GM, apply({ characterIds: [ALDARA] }))).toStrictEqual({
      ok: false,
      error: 'someone_is_dying',
    });
    expect(w.state.writes).toStrictEqual([]);
    expect(await w.apply(GM, apply({ characterIds: [BRUNO] }))).toStrictEqual({ ok: true, day: 5 });
  });

  test('gets up who is stable with 1 hit point and clears its death saves', async () => {
    const w = world();
    w.state.boards = [
      {
        id: BOARD_A,
        version: 7,
        tokens: [
          characterToken(1, ALDARA, {
            label: 'Aldara',
            conditions: ['unconscious', 'prone'],
            deathSaves: { successes: 2, failures: 1, stable: true },
          }),
        ],
      },
    ];
    w.state.sheets.set(ALDARA, sheet({ hitPoints: 0, updatedAt: 'stamp-a' }));
    expect(await w.apply(GM, apply())).toStrictEqual({ ok: true, day: 5 });
    const [write] = w.state.writes;
    expect(write?.boards[0]?.tokens).toStrictEqual([
      {
        id: 'a0000000-0000-4000-8000-000000000001',
        deathSuccesses: 0,
        deathFailures: 0,
        stable: false,
        conditions: ['prone'],
      },
    ]);
    expect(write?.sheets).toStrictEqual([
      { characterId: ALDARA, updatedAt: 'stamp-a', current: 1 },
    ]);
    expect(write?.event.body.who).toStrictEqual([{ name: 'Aldara', hp: 1, wakes: true }]);
  });

  describe('when the board or a sheet moves while it is worked out', () => {
    test('works it out again, once, from the start and with the same key', async () => {
      const w = world();
      w.state.applies.push({ applied: false, reason: 'stale' });
      expect(await w.apply(GM, apply())).toStrictEqual({ ok: true, day: 5 });
      expect(w.state.reads).toBe(2);
      expect(w.state.writes).toHaveLength(2);
      expect(w.state.writes[1]?.requestKey).toBe(w.state.writes[0]?.requestKey);
    });

    test('gives up with a conflict when it moves again', async () => {
      const w = world();
      w.state.applies.push(
        { applied: false, reason: 'stale' },
        { applied: false, reason: 'stale' },
      );
      expect(await w.apply(GM, apply())).toStrictEqual({ ok: false, error: 'conflict' });
      expect(w.state.writes).toHaveLength(2);
    });

    test('does not write again when the first attempt got through after all', async () => {
      const w = world();
      w.state.applies.push({ applied: false, reason: 'stale' });
      w.state.meanwhile = () => {
        w.state.done.add(key);
        w.state.dayNumber = 5;
      };
      const key = await lineKey();
      expect(await w.apply(GM, apply())).toStrictEqual({ ok: true, day: 5, replayed: true });
      expect(w.state.writes).toHaveLength(1);
    });
  });

  test.each(['day_moved', 'combat_running'] as const)(
    'says %s when the database does',
    async (reason) => {
      const w = world();
      w.state.applies.push({ applied: false, reason });
      expect(await w.apply(GM, apply())).toStrictEqual({ ok: false, error: reason });
      expect(w.state.writes).toHaveLength(1);
    },
  );

  test('says it was done when the database says another call did it', async () => {
    const w = world();
    w.state.applies.push({ applied: false, reason: 'replayed' });
    w.state.meanwhile = () => {
      w.state.dayNumber = 5;
    };
    expect(await w.apply(GM, apply())).toStrictEqual({ ok: true, day: 5, replayed: true });
    expect(w.state.writes).toHaveLength(1);
  });
});

describe('a profile with other numbers', () => {
  test('is rested as it says, with the dice it asks for rolled by the owner of the table under a key of each character', async () => {
    const w = world({
      policy: house,
      roll: ({ requestKey }) => (requestKey.endsWith('0') ? 3 : 6),
    });
    expect(await w.apply(GM, apply())).toStrictEqual({ ok: true, day: 5 });
    expect(w.state.rolls).toHaveLength(2);
    const keys = await Promise.all(
      [ALDARA, BRUNO].map((id) => idsFromKey(webCryptoSha256, `${KEY}:${id}`)()),
    );
    expect(w.state.rolls.map(({ requestKey }) => requestKey)).toStrictEqual(keys);
    expect(w.state.rolls[0]).toStrictEqual({
      campaignId: CAMPAIGN,
      rollerId: OWNER,
      requestKey: keys[0],
      spec: '1d10',
      purpose: 'Descanso largo',
      visibility: 'public',
    });
    const [write] = w.state.writes;
    expect(write?.sheets[0]).toMatchObject({ characterId: ALDARA });
    const gained = (index: number) => write?.event.body.who[index];
    expect(gained(0)?.hp).toBe(keys[0]?.endsWith('0') ? 3 : 6);
  });

  test('is not made when a die cannot be rolled', async () => {
    const w = world({ policy: house, roll: () => 'fail' });
    expect(await w.apply(GM, apply())).toStrictEqual({ ok: false, error: 'rate_limited' });
    expect(w.state.writes).toStrictEqual([]);
    expect(w.state.rolls).toHaveLength(1);
  });

  test('rolls the same dice when it is made again', async () => {
    const w = world({ policy: house });
    w.state.applies.push({ applied: false, reason: 'stale' });
    await w.apply(GM, apply());
    const keys = w.state.rolls.map(({ requestKey }) => requestKey);
    expect(keys).toHaveLength(4);
    expect(keys.slice(0, 2)).toStrictEqual(keys.slice(2));
  });
});
