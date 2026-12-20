import { describe, expect, test } from 'vitest';
import { webCryptoSha256 } from '../../../src/application/dice/verifyCommitment';
import type { RestPolicy } from '../../../src/domain/mechanics/RestPolicy';
import { srdRest } from '../../../src/domain/mechanics/srd/srdRest';
import { idsFromKey, uuidFromKey } from '../../../src/server/combat/uuidFromKey';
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
          short: { starts: true, dice: [{ sides: 10, total: 3, left: 2 }] },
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
          short: { starts: true, dice: [{ sides: 10, total: 3, left: 3 }] },
        },
      ],
      needs: { mode: 'off' },
      sleep: { on: false },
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
      short: { starts: false, dice: [] },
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
          visibility: 'all',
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
      [ALDARA, BRUNO].map((id) => idsFromKey(webCryptoSha256, `${KEY}:${id}:0`)()),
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

describe('the hit dice of a character', () => {
  const asking = (characterId: string) => ({ ...asked, characterId });

  test('are told to the game master, for any character of the table', async () => {
    const w = world();
    expect(await w.view(GM, asking(ALDARA))).toStrictEqual({
      ok: true,
      day: 4,
      short: {
        characterId: ALDARA,
        hitPoints: { current: 5, max: 20 },
        dice: [{ sides: 10, total: 3, left: 2, roll: '1d10+2' }],
        open: false,
      },
    });
  });

  test('are told to who plays the character, and to nobody else', async () => {
    const w = world();
    const own = await w.view(ANA, asking(BRUNO));
    expect(own.ok && own.short?.characterId).toBe(BRUNO);
    expect(await w.view(ANA, asking(ALDARA))).toStrictEqual({ ok: true, day: 4 });
    expect(await w.view('stranger', asking(BRUNO))).toStrictEqual({
      ok: false,
      error: 'campaign_not_found',
    });
  });

  test('say whether the character may spend them now, in the short rest that is open', async () => {
    const w = world();
    w.state.window = [BRUNO];
    const open = await w.view(GM, asking(BRUNO));
    expect(open.ok && open.short?.open).toBe(true);
    const closed = await w.view(GM, asking(ALDARA));
    expect(closed.ok && closed.short?.open).toBe(false);
  });

  test('say no roll for a die that cannot be spent', async () => {
    const w = world();
    w.state.sheets.set(BRUNO, sheet({ updatedAt: 'stamp-b', hitPoints: 0 }));
    w.state.spent.set(ALDARA, { '10': 3 });
    const bruno = await w.view(GM, asking(BRUNO));
    expect(bruno.ok && bruno.short?.dice).toStrictEqual([
      { sides: 10, total: 3, left: 3, roll: null },
    ]);
    const aldara = await w.view(GM, asking(ALDARA));
    expect(aldara.ok && aldara.short?.dice).toStrictEqual([
      { sides: 10, total: 3, left: 0, roll: null },
    ]);
  });

  test('are not told of a character that is not at the table or cannot be read', async () => {
    const w = world();
    expect(await w.view(GM, asking(CLARA))).toStrictEqual({ ok: true, day: 4 });
    w.state.sheets.delete(BRUNO);
    expect(await w.view(GM, asking(BRUNO))).toStrictEqual({ ok: true, day: 4 });
  });

  test('are not told for a campaign or a profile the server does not know', async () => {
    const none = world();
    none.state.campaign = null;
    expect(await none.view(GM, asking(ALDARA))).toStrictEqual({ ok: true, day: 4 });
    expect(await world({ policy: null }).view(GM, asking(ALDARA))).toStrictEqual({
      ok: true,
      day: 4,
    });
  });

  test('are told even with a combat on', async () => {
    const w = world();
    w.state.combat = true;
    const reply = await w.view(GM, asking(ALDARA));
    expect(reply.ok && reply.short?.characterId).toBe(ALDARA);
  });
});

describe('a short rest', () => {
  const short = (extra: object = {}) => apply({ kind: 'short', ...extra });

  test('opens the window for everyone that can spend, keeps the day and says who is at it', async () => {
    const w = world();
    expect(await w.apply(GM, short())).toStrictEqual({ ok: true, day: 4 });
    expect(w.state.shorts).toStrictEqual([
      {
        campaignId: CAMPAIGN,
        requestKey: await lineKey(),
        day: 4,
        window: [ALDARA, BRUNO],
        event: {
          actor: { kind: 'person', userId: GM },
          visibility: 'all',
          body: { what: 'short', day: 4, who: [{ name: 'Aldara' }, { name: 'Bruno' }] },
        },
      },
    ]);
    expect(w.state.writes).toStrictEqual([]);
    expect(w.state.rolls).toStrictEqual([]);
  });

  test('is for who is chosen', async () => {
    const w = world();
    await w.apply(GM, short({ characterIds: [BRUNO] }));
    expect(w.state.shorts[0]?.window).toStrictEqual([BRUNO]);
    expect(w.state.shorts[0]?.event.body.who).toStrictEqual([{ name: 'Bruno' }]);
  });

  test('does not wait for who is dying, who is left out of it', async () => {
    const w = world();
    w.state.sheets.set(ALDARA, sheet({ hitPoints: 0, updatedAt: 'stamp-a' }));
    expect(await w.apply(GM, short())).toStrictEqual({ ok: true, day: 4 });
    expect(w.state.shorts[0]?.window).toStrictEqual([BRUNO]);
    expect(await w.apply(GM, short({ characterIds: [ALDARA] }))).toStrictEqual({
      ok: false,
      error: 'invalid_target',
    });
    expect(w.state.shorts).toHaveLength(1);
  });

  test('is not made for nobody', async () => {
    const w = world();
    w.state.sheets.set(ALDARA, sheet({ hitPoints: 0, updatedAt: 'stamp-a' }));
    w.state.sheets.set(BRUNO, sheet({ hitPoints: 0, updatedAt: 'stamp-b' }));
    expect(await w.apply(GM, short())).toStrictEqual({ ok: false, error: 'nobody_to_rest' });
    expect(w.state.shorts).toStrictEqual([]);
  });

  test('that is interrupted gives nothing and leaves nobody able to spend', async () => {
    const w = world();
    expect(await w.apply(GM, short({ interrupted: true }))).toStrictEqual({ ok: true, day: 4 });
    expect(w.state.shorts[0]?.window).toStrictEqual([]);
    expect(w.state.shorts[0]?.event.body).toStrictEqual({
      what: 'short',
      day: 4,
      who: [{ name: 'Aldara' }, { name: 'Bruno' }],
      interrupted: true,
    });
  });

  test('is what a long rest is when it is interrupted: the day stays and they may spend', async () => {
    const w = world();
    w.state.sheets.set(ALDARA, sheet({ hitPoints: 0, updatedAt: 'stamp-a' }));
    expect(await w.apply(GM, apply({ interrupted: true }))).toStrictEqual({ ok: true, day: 4 });
    expect(w.state.writes).toStrictEqual([]);
    expect(w.state.shorts[0]?.window).toStrictEqual([BRUNO]);
    expect(w.state.shorts[0]?.event.body).toStrictEqual({
      what: 'long',
      day: 4,
      who: [{ name: 'Bruno' }],
      interrupted: true,
    });
  });

  test('is made once', async () => {
    const w = world();
    w.state.done.add(await lineKey());
    expect(await w.apply(GM, short())).toStrictEqual({ ok: true, day: 4, replayed: true });
    expect(w.state.shorts).toStrictEqual([]);
    expect(w.state.reads).toBe(0);
  });

  test('is not made for a day that is not the one the person saw, or with a combat on', async () => {
    const w = world();
    expect(await w.apply(GM, short({ day: 5 }))).toStrictEqual({ ok: false, error: 'day_moved' });
    w.state.combat = true;
    expect(await w.apply(GM, short())).toStrictEqual({ ok: false, error: 'combat_running' });
    expect(w.state.shorts).toStrictEqual([]);
  });

  test.each(['day_moved', 'combat_running'] as const)(
    'says %s when the database does',
    async (reason) => {
      const w = world();
      w.state.shortApplies.push({ applied: false, reason });
      expect(await w.apply(GM, short())).toStrictEqual({ ok: false, error: reason });
    },
  );

  test('says it was done when the database says another call did it', async () => {
    const w = world();
    w.state.shortApplies.push({ applied: false, reason: 'replayed' });
    expect(await w.apply(GM, short())).toStrictEqual({ ok: true, day: 4, replayed: true });
    expect(w.state.shorts).toHaveLength(1);
  });

  test('is the game master’s alone', async () => {
    const w = world();
    expect(await w.apply(ANA, short())).toStrictEqual({ ok: false, error: 'forbidden' });
  });

  test('leaves out of the line who the group is not shown', async () => {
    const w = world();
    w.state.boards = [
      {
        id: BOARD_A,
        version: 7,
        tokens: [
          characterToken(1, ALDARA, { label: 'Aldara', side: 'foe', hidden: true }),
          characterToken(2, BRUNO, { label: 'Bruno' }),
        ],
      },
    ];
    await w.apply(GM, short());
    expect(w.state.shorts[0]?.window).toStrictEqual([ALDARA, BRUNO]);
    expect(w.state.shorts[0]?.event.body.who).toStrictEqual([{ name: 'Bruno' }]);
  });
});

describe('spending a hit die', () => {
  const spendBody = (extra: object = {}) => ({
    campaignId: CAMPAIGN,
    characterId: ALDARA,
    requestKey: KEY,
    sides: 10,
    ...extra,
  });
  const open = (...who: string[]) => {
    const w = world({ roll: () => 6 });
    w.state.window = who;
    return w;
  };

  test('rolls the die with the modifier of the sheet and heals what it says, written under the key of the line', async () => {
    const w = open(ALDARA, BRUNO);
    expect(await w.spend(GM, spendBody())).toStrictEqual({ ok: true, healed: 6 });
    expect(w.state.rolls).toStrictEqual([
      {
        campaignId: CAMPAIGN,
        rollerId: OWNER,
        requestKey: await idsFromKey(webCryptoSha256, `${KEY}:die`)(),
        spec: '1d10+2',
        purpose: 'Dado de golpe',
        visibility: 'public',
      },
    ]);
    expect(w.state.spends).toStrictEqual([
      {
        campaignId: CAMPAIGN,
        requestKey: await lineKey(),
        characterId: ALDARA,
        sides: 10,
        limit: 3,
        heal: 6,
        maxHitPoints: 20,
        event: {
          actor: { kind: 'person', userId: GM },
          visibility: 'all',
          body: { what: 'spent', day: 4, who: [{ name: 'Aldara', die: 10 }] },
        },
      },
    ]);
  });

  test('is spent by who plays the character, and by nobody else but the game master', async () => {
    const w = open(ALDARA, BRUNO);
    expect(await w.spend(ANA, spendBody({ characterId: BRUNO }))).toMatchObject({ ok: true });
    expect(w.state.spends[0]?.event.actor).toStrictEqual({ kind: 'person', userId: ANA });
    expect(await w.spend(ANA, spendBody())).toStrictEqual({ ok: false, error: 'forbidden' });
    expect(await w.spend('stranger', spendBody())).toStrictEqual({
      ok: false,
      error: 'campaign_not_found',
    });
    expect(w.state.spends).toHaveLength(1);
  });

  test('heals one hit point at least and never above the maximum', async () => {
    const w = world({ roll: () => -3 });
    w.state.window = [ALDARA];
    await w.spend(GM, spendBody());
    expect(w.state.spends[0]?.heal).toBe(1);
    const big = world({ roll: () => 99 });
    big.state.window = [ALDARA];
    await big.spend(GM, spendBody());
    expect(big.state.spends[0]?.heal).toBe(15);
  });

  test('rolls with a negative modifier as it is', async () => {
    const w = open(ALDARA);
    w.state.sheets.set(ALDARA, sheet({ updatedAt: 'stamp-a', constitutionModifier: -2 }));
    await w.spend(GM, spendBody());
    expect(w.state.rolls[0]?.spec).toBe('1d10-2');
  });

  test('is done once: with the key in the record it says so and rolls nothing', async () => {
    const w = open(ALDARA);
    w.state.done.add(await lineKey());
    expect(await w.spend(GM, spendBody())).toStrictEqual({ ok: true, replayed: true });
    expect(w.state.rolls).toStrictEqual([]);
    expect(w.state.spends).toStrictEqual([]);
    expect(w.state.reads).toBe(0);
  });

  test('rolls the same die for the same key', async () => {
    const w = open(ALDARA);
    await w.spend(GM, spendBody());
    await w.spend(GM, spendBody());
    expect(w.state.rolls[1]?.requestKey).toBe(w.state.rolls[0]?.requestKey);
  });

  test('refuses what is not a request', async () => {
    const w = open(ALDARA);
    expect(await w.spend(GM, { campaignId: CAMPAIGN })).toStrictEqual({
      ok: false,
      error: 'invalid_request',
    });
  });

  test('is unavailable for a campaign or a profile the server does not know', async () => {
    const none = open(ALDARA);
    none.state.campaign = null;
    expect(await none.spend(GM, spendBody())).toStrictEqual({ ok: false, error: 'unavailable' });
    const unknown = world({ policy: null });
    unknown.state.window = [ALDARA];
    expect(await unknown.spend(GM, spendBody())).toStrictEqual({
      ok: false,
      error: 'unavailable',
    });
  });

  test('needs a short rest that is open', async () => {
    const w = open();
    expect(await w.spend(GM, spendBody())).toStrictEqual({ ok: false, error: 'no_short_rest' });
    expect(w.state.reads).toBe(0);
  });

  test('is only for who is in it', async () => {
    const w = open(BRUNO);
    expect(await w.spend(GM, spendBody())).toStrictEqual({ ok: false, error: 'invalid_target' });
    expect(await w.spend(GM, spendBody({ characterId: CLARA }))).toStrictEqual({
      ok: false,
      error: 'invalid_target',
    });
    w.state.window = [ALDARA];
    w.state.sheets.delete(ALDARA);
    expect(await w.spend(GM, spendBody())).toStrictEqual({ ok: false, error: 'invalid_target' });
    expect(w.state.rolls).toStrictEqual([]);
  });

  test('is for a die the character has left, and for a character that is up', async () => {
    const w = open(ALDARA, BRUNO);
    expect(await w.spend(GM, spendBody({ sides: 12 }))).toStrictEqual({
      ok: false,
      error: 'cannot_spend',
    });
    w.state.spent.set(ALDARA, { '10': 3 });
    expect(await w.spend(GM, spendBody())).toStrictEqual({ ok: false, error: 'cannot_spend' });
    w.state.sheets.set(BRUNO, sheet({ updatedAt: 'stamp-b', hitPoints: 0 }));
    expect(await w.spend(GM, spendBody({ characterId: BRUNO }))).toStrictEqual({
      ok: false,
      error: 'cannot_spend',
    });
    expect(w.state.rolls).toStrictEqual([]);
  });

  test('is not spent when the die cannot be rolled', async () => {
    const w = world({ roll: () => 'fail' });
    w.state.window = [ALDARA];
    expect(await w.spend(GM, spendBody())).toStrictEqual({ ok: false, error: 'rate_limited' });
    expect(w.state.spends).toStrictEqual([]);
  });

  test('is said to the game master alone when the group is not shown the character', async () => {
    const w = open(ALDARA);
    w.state.boards = [
      {
        id: BOARD_A,
        version: 7,
        tokens: [characterToken(1, ALDARA, { label: 'Aldara', side: 'foe', hidden: true })],
      },
    ];
    await w.spend(GM, spendBody());
    expect(w.state.spends[0]?.event.visibility).toBe('gm');
  });

  test('says what the database says: closed, unfit, or done by another call', async () => {
    const w = open(ALDARA);
    w.state.spendResults.push({ spent: false, reason: 'closed' });
    expect(await w.spend(GM, spendBody())).toStrictEqual({ ok: false, error: 'no_short_rest' });
    w.state.spendResults.push({ spent: false, reason: 'unfit' });
    expect(await w.spend(GM, spendBody())).toStrictEqual({ ok: false, error: 'cannot_spend' });
    w.state.spendResults.push({ spent: false, reason: 'replayed' });
    expect(await w.spend(GM, spendBody())).toStrictEqual({ ok: true, replayed: true });
  });

  test('can be done by two people at once: each writes what it rolled', async () => {
    const w = open(ALDARA, BRUNO);
    await Promise.all([w.spend(GM, spendBody()), w.spend(ANA, spendBody({ characterId: BRUNO }))]);
    expect(w.state.spends.map(({ characterId }) => characterId).sort()).toStrictEqual(
      [ALDARA, BRUNO].sort(),
    );
  });
});

describe('the companions in a short rest', () => {
  const short = (extra: object = {}) => apply({ kind: 'short', ...extra });
  /** A table where an AI plays the characters named, and the short rest that opens is for those named too. */
  const open = (companions: string[], window = [ALDARA, BRUNO]) => {
    const w = world({ roll: () => 6 });
    w.state.companions = companions;
    w.state.window = window;
    return w;
  };
  const heals = (w: ReturnType<typeof world>) =>
    w.state.spends.map(({ characterId, sides, heal }) => [characterId, sides, heal]);
  /** The key of the hit die a character spends when it has spent that many already. */
  const dieKey = async (characterId: string, spentSoFar: number) =>
    idsFromKey(
      webCryptoSha256,
      await uuidFromKey(webCryptoSha256, `${await lineKey()}:${characterId}:${spentSoFar}`, 0),
    )();

  test('spend their dice while they miss the average of one, through the use case of the game master', async () => {
    const w = open([ALDARA]);
    expect(await w.apply(GM, short())).toStrictEqual({ ok: true, day: 4 });
    expect(heals(w)).toStrictEqual([
      [ALDARA, 10, 6],
      [ALDARA, 10, 6],
    ]);
    expect(w.state.spends[0]).toMatchObject({
      campaignId: CAMPAIGN,
      requestKey: await dieKey(ALDARA, 1),
      limit: 3,
      maxHitPoints: 20,
      event: {
        actor: { kind: 'person', userId: GM },
        body: { what: 'spent', day: 4, who: [{ name: 'Aldara', die: 10 }] },
      },
    });
    expect(w.state.spends[1]?.requestKey).toBe(await dieKey(ALDARA, 2));
    expect(w.state.rolls.map(({ spec, purpose }) => [spec, purpose])).toStrictEqual([
      ['1d10+2', 'Dado de golpe'],
      ['1d10+2', 'Dado de golpe'],
    ]);
  });

  test('stop when the next die would be spent for less than its average', async () => {
    const w = open([ALDARA]);
    w.state.spent.set(ALDARA, {});
    w.state.sheets.set(ALDARA, sheet({ hitPoints: 14, updatedAt: 'stamp-a' }));
    await w.apply(GM, short());
    expect(heals(w)).toStrictEqual([[ALDARA, 10, 6]]);
  });

  test('spend nothing for what they miss that is under the average of the die', async () => {
    const w = open([ALDARA]);
    w.state.sheets.set(ALDARA, sheet({ hitPoints: 15, updatedAt: 'stamp-a' }));
    await w.apply(GM, short());
    expect(w.state.spends).toStrictEqual([]);
  });

  test('stop when they have no dice left to spend', async () => {
    const w = open([ALDARA]);
    w.state.spent.set(ALDARA, { '10': 2 });
    await w.apply(GM, short());
    expect(heals(w)).toStrictEqual([[ALDARA, 10, 6]]);
  });

  test('are no one whom a person plays, nor one out of the window of the rest', async () => {
    const w = open([BRUNO], [ALDARA]);
    w.state.sheets.set(BRUNO, sheet({ hitPoints: 1, updatedAt: 'stamp-b' }));
    await w.apply(GM, short());
    expect(w.state.spends).toStrictEqual([]);
    const people = open([]);
    await people.apply(GM, short());
    expect(people.state.spends).toStrictEqual([]);
  });

  test('go one after another, in the order the table lists them', async () => {
    const w = open([BRUNO, ALDARA]);
    w.state.sheets.set(BRUNO, sheet({ hitPoints: 10, updatedAt: 'stamp-b' }));
    w.state.spent.set(ALDARA, { '10': 2 });
    await w.apply(GM, short());
    expect(heals(w)).toStrictEqual([
      [BRUNO, 10, 6],
      [ALDARA, 10, 6],
    ]);
  });

  test('are all for the long rest that is interrupted, and none for the one that is not or the short one that is', async () => {
    const long = open([ALDARA]);
    await long.apply(GM, apply({ interrupted: true }));
    expect(long.state.spends).toHaveLength(2);
    const whole = open([ALDARA]);
    await whole.apply(GM, apply());
    expect(whole.state.spends).toStrictEqual([]);
    const nothing = open([ALDARA]);
    await nothing.apply(GM, short({ interrupted: true }));
    expect(nothing.state.spends).toStrictEqual([]);
  });

  test('wait for the rest to be made: a rest that is refused spends nothing', async () => {
    const w = open([ALDARA]);
    w.state.combat = true;
    expect(await w.apply(GM, short())).toStrictEqual({ ok: false, error: 'combat_running' });
    expect(w.state.spends).toStrictEqual([]);
  });

  test('go on with the dice that are left when the rest is asked for again, and never spend one twice', async () => {
    const w = open([ALDARA]);
    w.state.done.add(await lineKey());
    w.state.spent.set(ALDARA, { '10': 2 });
    expect(await w.apply(GM, short())).toStrictEqual({ ok: true, day: 4, replayed: true });
    expect(w.state.shorts).toStrictEqual([]);
    expect(w.state.spends.map(({ requestKey }) => requestKey)).toStrictEqual([
      await dieKey(ALDARA, 2),
    ]);
  });

  test('go on as well when the database says another call made the rest', async () => {
    const w = open([ALDARA]);
    w.state.shortApplies.push({ applied: false, reason: 'replayed' });
    expect(await w.apply(GM, short())).toStrictEqual({ ok: true, day: 4, replayed: true });
    expect(w.state.spends).toHaveLength(2);
  });

  test('ask for the same dice every time the same rest is made', async () => {
    const first = open([ALDARA]);
    const second = open([ALDARA]);
    await first.apply(GM, short());
    await second.apply(GM, short());
    expect(first.state.spends.map(({ requestKey }) => requestKey)).toStrictEqual(
      second.state.spends.map(({ requestKey }) => requestKey),
    );
    expect(new Set(first.state.spends.map(({ requestKey }) => requestKey)).size).toBe(2);
  });

  test('stop when a die is not spent: the rest is made all the same', async () => {
    const closed = open([ALDARA]);
    closed.state.spendResults.push({ spent: false, reason: 'closed' });
    expect(await closed.apply(GM, short())).toStrictEqual({ ok: true, day: 4 });
    expect(closed.state.spends).toHaveLength(1);
    const twice = open([ALDARA]);
    twice.state.spendResults.push({ spent: false, reason: 'replayed' });
    await twice.apply(GM, short());
    expect(twice.state.spends).toHaveLength(1);
    const unrolled = world({ roll: () => 'fail' });
    unrolled.state.companions = [ALDARA];
    unrolled.state.window = [ALDARA];
    expect(await unrolled.apply(GM, short())).toStrictEqual({ ok: true, day: 4 });
    expect(unrolled.state.spends).toStrictEqual([]);
  });

  test('each look at their own hit points, not at those of whoever is first at the table', async () => {
    const w = open([BRUNO]);
    await w.apply(GM, short());
    expect(w.state.spends).toStrictEqual([]);
  });

  test('leave out who is not at the table, whose sheet cannot be read or whose rules are unknown', async () => {
    const away = open([CLARA], [CLARA]);
    await away.apply(GM, short());
    expect(away.state.spends).toStrictEqual([]);
    const unreadable = open([ALDARA]);
    unreadable.state.sheets.delete(ALDARA);
    await unreadable.apply(GM, short());
    expect(unreadable.state.spends).toStrictEqual([]);
    const unknown = world({ policy: null });
    unknown.state.companions = [ALDARA];
    unknown.state.window = [ALDARA];
    unknown.state.done.add(await lineKey());
    expect(await unknown.apply(GM, short())).toMatchObject({ ok: true, replayed: true });
    expect(unknown.state.spends).toStrictEqual([]);
  });
});

describe('a profile with other dice', () => {
  /** A house with two dice for each level that heals twice what is rolled and lets a die of any size be tried. */
  const generous: RestPolicy = {
    ...srdRest,
    hitDicePool: (classes) => ({ '10': classes.reduce((sum, { level }) => sum + 2 * level, 0) }),
    hitDieRoll: (_sleeper, sides) => `2d${sides}`,
    afterHitDie: (sleeper, _sides, rolled) => ({
      ...sleeper,
      hitPoints: Math.min(sleeper.maxHitPoints, sleeper.hitPoints + 2 * rolled),
    }),
  };

  test('passes through the server as it says it: the dice it has, what it rolls and what it heals', async () => {
    const w = world({ policy: generous, roll: () => 4 });
    w.state.window = [ALDARA];
    await w.spend(GM, { campaignId: CAMPAIGN, characterId: ALDARA, requestKey: KEY, sides: 10 });
    expect(w.state.rolls[0]?.spec).toBe('2d10');
    expect(w.state.spends[0]).toMatchObject({ limit: 6, heal: 8 });
    const view = await w.view(GM, { campaignId: CAMPAIGN, characterId: ALDARA });
    expect(view.ok && view.short?.dice).toStrictEqual([
      { sides: 10, total: 6, left: 5, roll: '2d10' },
    ]);
  });

  test('has no limit for a die it does not count, which the database then refuses', async () => {
    const w = world({ policy: generous });
    w.state.window = [ALDARA];
    await w.spend(GM, { campaignId: CAMPAIGN, characterId: ALDARA, requestKey: KEY, sides: 6 });
    expect(w.state.spends[0]?.limit).toBe(0);
  });
});
