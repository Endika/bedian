import { describe, expect, test } from 'vitest';
import { COMBAT_BODIES } from '../../../src/application/gamelog/combatEvents';
import {
  ANA,
  ARIA,
  BEN,
  BRAN,
  CAMPAIGN,
  cast,
  GM,
  GOB1,
  GOB2,
  KEY,
  KEY2,
  ORC,
  SHADE,
  world,
} from './world';

const FOES = [GOB1, GOB2, ORC];

/** Aria (1), the goblins (2), Bran (3) and the orc (4), from naturals given in the order of the ids of their leads. */
const NATURALS = [20, 10, 15, 5];

const rowOf = (w: Awaited<ReturnType<typeof begun>>, tokenId: string) =>
  w.combats.combat?.combatants.find((one) => one.tokenId === tokenId) as NonNullable<
    typeof w.combats.combat
  >['combatants'][number];

const dying = (token: ReturnType<typeof cast>[number]) => ({
  ...token,
  hpCurrent: 0,
  deathSaves: { successes: 0, failures: 0, stable: false },
});

async function begun(
  options: Parameters<typeof world>[0] = {},
  tokenIds = [ARIA, BRAN, GOB1, GOB2, ORC],
) {
  const w = world({ naturals: [...NATURALS], ...options });
  const started = await w.start(GM, { campaignId: CAMPAIGN, requestKey: KEY, tokenIds });
  expect(started.ok).toBe(true);
  const end = (user: string, round: number, position: number, key = KEY2) =>
    w.endTurn(user, { campaignId: CAMPAIGN, requestKey: key, round, position });
  const turns = () =>
    w.combats.events
      .filter(({ body }) => body.step === 'turn' || body.step === 'round')
      .map(({ body }) => `${body.step}:${body.round}`);
  return { ...w, end, turns };
}

describe('ending a turn', () => {
  test('refuses what is not a request, a stranger and a table with no combat', async () => {
    const w = world();
    expect(await w.endTurn(GM, { campaignId: CAMPAIGN })).toStrictEqual({
      ok: false,
      error: 'invalid_request',
    });
    const body = { campaignId: CAMPAIGN, requestKey: KEY, round: 1, position: 1 };
    expect(await w.endTurn('stranger', body)).toStrictEqual({
      ok: false,
      error: 'campaign_not_found',
    });
    expect(await w.endTurn(GM, body)).toStrictEqual({ ok: false, error: 'no_combat' });
    w.combats.campaignOf = async () => null;
    expect(await w.endTurn(GM, body)).toStrictEqual({ ok: false, error: 'campaign_not_found' });
  });

  test('says it cannot for a profile the server does not play', async () => {
    const w = await begun();
    w.combats.campaign.profileId = 'house';
    expect(await w.end(GM, 1, 1)).toStrictEqual({ ok: false, error: 'unavailable' });
  });

  test('is for whoever owns a creature of the slot, or the game master', async () => {
    const w = await begun();
    expect(await w.end(BEN, 1, 1)).toStrictEqual({ ok: false, error: 'not_your_turn' });
    expect(await w.end('stranger', 1, 1)).toStrictEqual({ ok: false, error: 'campaign_not_found' });
    expect(await w.end(ANA, 1, 1)).toStrictEqual({ ok: true, ended: false, round: 1, position: 2 });
    expect(await w.end(ANA, 1, 2)).toStrictEqual({ ok: false, error: 'not_your_turn' });
    expect(await w.end(GM, 1, 2)).toStrictEqual({ ok: true, ended: false, round: 1, position: 3 });
    expect(await w.end(BEN, 1, 3)).toStrictEqual({ ok: true, ended: false, round: 1, position: 4 });
  });

  test('passes the turn with the lines of the turn it begins and of the round when one begins', async () => {
    const w = await begun();
    await w.end(ANA, 1, 1);
    await w.end(GM, 1, 2);
    await w.end(BEN, 1, 3);
    expect(await w.end(GM, 1, 4)).toStrictEqual({ ok: true, ended: false, round: 2, position: 1 });
    expect(w.turns()).toStrictEqual([
      'round:1',
      'turn:1',
      'turn:1',
      'turn:1',
      'turn:1',
      'round:2',
      'turn:2',
    ]);
    const goblins = w.combats.events.filter(({ body }) => body.step === 'turn')[1];
    expect(goblins?.body).toMatchObject({ who: { token_id: GOB1, name: 'Goblin' }, group: 2 });
    expect(goblins?.actor).toStrictEqual({ kind: 'person', userId: ANA });
    expect(w.combats.combat).toMatchObject({ round: 2, position: 1 });
  });

  test('passes one turn when the same request comes twice', async () => {
    const w = await begun();
    expect(await w.end(ANA, 1, 1)).toStrictEqual({ ok: true, ended: false, round: 1, position: 2 });
    const lines = w.combats.events.length;
    expect(await w.end(ANA, 1, 1)).toStrictEqual({ ok: true, ended: false, round: 1, position: 2 });
    expect(await w.end(GM, 1, 1)).toStrictEqual({ ok: true, ended: false, round: 1, position: 2 });
    expect(w.combats.events).toHaveLength(lines);
    expect(await w.end(GM, 9, 2)).toStrictEqual({ ok: true, ended: false, round: 1, position: 2 });
  });

  test('says the turn is where it is when someone else passes it between its look and its write', async () => {
    const w = await begun();
    w.combats.advance = async () => ({ ok: false, reason: 'turn_moved' });
    expect(await w.end(ANA, 1, 1)).toStrictEqual({ ok: true, ended: false, round: 1, position: 1 });
    w.combats.combat = null;
    w.combats.advance = async () => ({ ok: false, reason: 'turn_moved' });
    expect(await w.end(GM, 1, 1)).toStrictEqual({ ok: false, error: 'no_combat' });
  });

  test('says the combat ended when someone ends it while the turn is being passed', async () => {
    const w = await begun();
    const advance = w.combats.advance;
    w.combats.advance = async (input) => {
      const done = await advance(input);
      w.combats.combat = null;
      return done;
    };
    expect(await w.end(ANA, 1, 1)).toStrictEqual({ ok: true, ended: true });
    const lost = await begun();
    lost.combats.advance = async () => {
      lost.combats.combat = null;
      return { ok: false, reason: 'turn_moved' };
    };
    expect(await lost.end(ANA, 1, 1)).toStrictEqual({ ok: true, ended: true });
  });

  test('skips what cannot act: fallen, dead, stable and off the board', async () => {
    const w = await begun();
    w.token(GOB1).hpCurrent = 0;
    w.token(GOB2).hpCurrent = 0;
    expect(await w.end(ANA, 1, 1)).toStrictEqual({ ok: true, ended: false, round: 1, position: 3 });
    Object.assign(w.token(BRAN), {
      hpCurrent: 0,
      deathSaves: { successes: 0, failures: 3, stable: false },
    });
    expect(await w.end(BEN, 1, 3)).toStrictEqual({ ok: true, ended: false, round: 1, position: 4 });
    Object.assign(w.token(ARIA), {
      hpCurrent: 0,
      deathSaves: { successes: 3, failures: 0, stable: true },
    });
    expect(await w.end(GM, 1, 4)).toStrictEqual({ ok: true, ended: false, round: 2, position: 4 });
    w.boards.board.tokens = w.boards.board.tokens.filter(({ id }) => id !== ORC);
    expect(w.dice.requests).toHaveLength(4);
  });

  test('lets a group act while any of its creatures is up', async () => {
    const w = await begun();
    w.token(GOB1).hpCurrent = 0;
    expect(await w.end(ANA, 1, 1)).toStrictEqual({ ok: true, ended: false, round: 1, position: 2 });
    const turn = w.combats.events.filter(({ body }) => body.step === 'turn')[1];
    expect(turn?.body.who).toStrictEqual({ token_id: GOB2, name: 'Goblin' });
    expect(turn?.body).not.toHaveProperty('group');
  });

  test('does not show a turn that only the game master sees, and shows a disguised one by its disguise', async () => {
    const tokens = cast().map((token) => {
      if (token.id === SHADE) return { ...token, visibleToParty: false };
      if (token.id === ORC)
        return { ...token, cover: { label: 'Mercader', side: 'neutral' as const, portrait: null } };
      return token;
    });
    const w = await begun({ tokens, naturals: [20, 10, 15, 5, 2] }, [ARIA, BRAN, GOB1, ORC, SHADE]);
    await w.end(ANA, 1, 1);
    await w.end(GM, 1, 2);
    await w.end(BEN, 1, 3);
    await w.end(GM, 1, 4);
    const turns = w.combats.events.filter(({ body }) => body.step === 'turn');
    const seen = turns.map(({ visibility, body }) => [
      visibility,
      (body.who as { name: string } | null)?.name,
    ]);
    expect(seen).toContainEqual(['gm', 'Sombra']);
    expect(seen).toContainEqual(['gm', 'Orco']);
    expect(seen).toContainEqual(['all', 'Mercader']);
    const forGroup = JSON.stringify(
      w.combats.events.filter(({ visibility }) => visibility === 'all'),
    );
    expect(forGroup).not.toContain('Sombra');
    expect(forGroup).not.toContain(SHADE);
    for (const { kind, body } of w.combats.events)
      expect(() => COMBAT_BODIES[kind]?.(body)).not.toThrow();
  });

  describe('a character that is dying', () => {
    const near = () =>
      begun({ tokens: cast().map((token) => (token.id === BRAN ? dying(token) : token)) });

    test('that fell in its own turn this round, to an attack its walk provoked, rolls its first save in its next turn', async () => {
      const w = await near();
      rowOf(w, BRAN).fellRound = 1;
      await w.end(ANA, 1, 1);
      await w.end(GM, 1, 2);
      expect(w.dice.requests).toHaveLength(NATURALS.length);
      expect(w.token(BRAN).deathSaves).toStrictEqual({ successes: 0, failures: 0, stable: false });
      expect(w.combats.events.some(({ body }) => body.what === 'death_save')).toBe(false);
    });

    test('that fell in an earlier round rolls as its turn begins', async () => {
      const w = await near();
      rowOf(w, BRAN).fellRound = 0;
      w.dice.naturals.push(12);
      await w.end(ANA, 1, 1);
      await w.end(GM, 1, 2);
      expect(w.token(BRAN).deathSaves.successes).toBe(1);
    });

    test('rolls its death save as its turn begins, with its keys from the combat, and goes on', async () => {
      const w = await near();
      w.dice.naturals.push(12);
      await w.end(ANA, 1, 1);
      expect(await w.end(GM, 1, 2)).toStrictEqual({
        ok: true,
        ended: false,
        round: 1,
        position: 4,
      });
      expect(w.token(BRAN).deathSaves).toStrictEqual({ successes: 1, failures: 0, stable: false });
      const save = w.dice.requests.at(-1);
      expect(save).toMatchObject({
        spec: '1d20',
        rollerId: 'owner',
        visibility: 'public',
        purpose: 'Salvación contra muerte de Bran',
      });
      const lines = w.combats.events.filter(({ body }) => body.what === 'death_save');
      expect(lines).toHaveLength(1);
      expect(lines[0]).toMatchObject({
        visibility: 'all',
        actor: { kind: 'person', userId: 'owner' },
        body: {
          who: { token_id: BRAN, name: 'Bran' },
          spec: '1d20',
          total: 12,
          natural: 12,
          outcome: 'success',
        },
      });
      expect(w.combats.keys).toHaveLength(1);
      expect(w.turns().slice(-3)).toStrictEqual(['turn:1', 'turn:1', 'turn:1']);
    });

    test('keeps the turn on a natural 20: it is up with 1 hit point and nothing against it', async () => {
      const w = await begun({
        tokens: cast().map((token) =>
          token.id === BRAN
            ? {
                ...dying(token),
                conditions: ['unconscious', 'poisoned'],
                deathSaves: { successes: 1, failures: 2, stable: false },
              }
            : token,
        ),
      });
      w.dice.naturals.push(20);
      await w.end(ANA, 1, 1);
      expect(await w.end(GM, 1, 2)).toStrictEqual({
        ok: true,
        ended: false,
        round: 1,
        position: 3,
      });
      expect(w.token(BRAN)).toMatchObject({
        hpCurrent: 1,
        conditions: ['poisoned'],
        deathSaves: { successes: 0, failures: 0, stable: false },
      });
      const effects = w.combats.events.filter(({ kind }) => kind === 'combat_effect');
      expect(effects.map(({ body }) => body)).toStrictEqual([
        { what: 'heal', who: { token_id: BRAN, name: 'Bran' }, amount: 1 },
      ]);
      const roll = w.combats.events.find(({ body }) => body.what === 'death_save');
      expect(roll?.body).toMatchObject({ natural: 20, outcome: 'success' });
    });

    test('fails twice on a natural 1, and dies at the third failure', async () => {
      const w = await begun({
        tokens: cast().map((token) =>
          token.id === BRAN
            ? { ...dying(token), deathSaves: { successes: 0, failures: 1, stable: false } }
            : token,
        ),
      });
      w.dice.naturals.push(1);
      await w.end(ANA, 1, 1);
      await w.end(GM, 1, 2);
      expect(w.token(BRAN).deathSaves).toStrictEqual({ successes: 0, failures: 3, stable: false });
      expect(w.combats.events.find(({ body }) => body.what === 'death_save')?.body).toMatchObject({
        outcome: 'failure',
        natural: 1,
      });
      expect(
        w.combats.events
          .filter(({ kind }) => kind === 'combat_effect')
          .map(({ body }) => body.what),
      ).toStrictEqual(['dead']);
    });

    test('is stable at the third success', async () => {
      const w = await begun({
        tokens: cast().map((token) =>
          token.id === BRAN
            ? { ...dying(token), deathSaves: { successes: 2, failures: 1, stable: false } }
            : token,
        ),
      });
      w.dice.naturals.push(10);
      await w.end(ANA, 1, 1);
      await w.end(GM, 1, 2);
      expect(w.token(BRAN).deathSaves).toStrictEqual({ successes: 3, failures: 1, stable: true });
      expect(
        w.combats.events
          .filter(({ kind }) => kind === 'combat_effect')
          .map(({ body }) => body.what),
      ).toStrictEqual(['stable']);
    });

    test('fails once on a roll under 10', async () => {
      const w = await near();
      w.dice.naturals.push(9);
      await w.end(ANA, 1, 1);
      await w.end(GM, 1, 2);
      expect(w.token(BRAN).deathSaves).toStrictEqual({ successes: 0, failures: 1, stable: false });
      expect(w.combats.events.find(({ body }) => body.what === 'death_save')?.body).toMatchObject({
        outcome: 'failure',
      });
      expect(w.combats.events.filter(({ kind }) => kind === 'combat_effect')).toHaveLength(0);
    });

    test('is not rolled for twice when the request that began it falls and is made again', async () => {
      const w = await near();
      w.dice.naturals.push(15, 4);
      await w.end(ANA, 1, 1);
      w.combats.crashOn('apply');
      await expect(w.end(GM, 1, 2)).rejects.toThrow('apply crashed');
      expect(w.combats.combat).toMatchObject({ round: 1, position: 3 });
      expect(w.combats.keys).toHaveLength(0);
      expect(await w.end(GM, 1, 3, 'e0000000-0000-4000-8000-0000000000cc')).toStrictEqual({
        ok: true,
        ended: false,
        round: 1,
        position: 4,
      });
      const saves = w.dice.requests.filter(({ spec }) => spec === '1d20');
      expect(saves).toHaveLength(2);
      expect(new Set(saves.map(({ requestKey }) => requestKey)).size).toBe(1);
      expect(w.dice.naturals).toStrictEqual([4]);
      expect(w.token(BRAN).deathSaves.successes).toBe(1);
    });

    test('is finished by the next end of turn when the crash left the turn parked on it, even by someone else', async () => {
      const w = await near();
      w.dice.naturals.push(15);
      await w.end(ANA, 1, 1);
      w.combats.crashOn('apply');
      await expect(w.end(GM, 1, 2)).rejects.toThrow();
      const requestsBefore = w.dice.requests.filter(({ spec }) => spec === '1d20');
      expect(await w.end(BEN, 1, 3)).toStrictEqual({
        ok: true,
        ended: false,
        round: 1,
        position: 4,
      });
      const keys = w.dice.requests
        .filter(({ spec }) => spec === '1d20')
        .map(({ requestKey }) => requestKey);
      expect(new Set(keys).size).toBe(1);
      expect(requestsBefore).toHaveLength(1);
    });

    test('is not rolled for again in another round with the same key', async () => {
      const w = await near();
      w.dice.naturals.push(15, 15);
      await w.end(ANA, 1, 1);
      await w.end(GM, 1, 2);
      await w.end(GM, 1, 4);
      await w.end(ANA, 2, 1);
      await w.end(GM, 2, 2);
      const keys = w.dice.requests
        .filter(({ spec }) => spec === '1d20')
        .map(({ requestKey }) => requestKey);
      expect(keys).toHaveLength(2);
      expect(new Set(keys).size).toBe(2);
      expect(w.token(BRAN).deathSaves.successes).toBe(2);
    });

    test('tries again, with the same keys, when the board moved under the save', async () => {
      const w = await near();
      w.dice.naturals.push(15);
      await w.end(ANA, 1, 1);
      w.combats.beforeApply(() => {
        w.boards.board.version += 1;
      });
      await w.end(GM, 1, 2);
      expect(w.token(BRAN).deathSaves.successes).toBe(1);
      const keys = w.dice.requests
        .filter(({ spec }) => spec === '1d20')
        .map(({ requestKey }) => requestKey);
      expect(keys).toHaveLength(2);
      expect(new Set(keys).size).toBe(1);
    });

    test('gives up when the board keeps moving', async () => {
      const w = await near();
      w.dice.naturals.push(15);
      await w.end(ANA, 1, 1);
      const apply = w.combats.apply;
      w.combats.apply = async (input) => {
        w.boards.board.version += 1;
        return apply(input);
      };
      expect(await w.end(GM, 1, 2)).toStrictEqual({ ok: false, error: 'unavailable' });
      expect(w.token(BRAN).deathSaves.successes).toBe(0);
    });

    test('leaves the turn where it is when someone passes it during the save', async () => {
      const w = await near();
      w.dice.naturals.push(15);
      await w.end(ANA, 1, 1);
      w.combats.beforeApply(() => {
        (w.combats.combat as { position: number }).position = 4;
      });
      expect(await w.end(GM, 1, 2)).toStrictEqual({
        ok: true,
        ended: false,
        round: 1,
        position: 4,
      });
      expect(w.token(BRAN).deathSaves.successes).toBe(0);
    });

    test('ends the pass when the combat is over by the time the save is done', async () => {
      const w = await near();
      w.dice.naturals.push(15);
      await w.end(ANA, 1, 1);
      const apply = w.combats.apply;
      w.combats.apply = async (input) => {
        const done = await apply(input);
        w.combats.combat = null;
        return done;
      };
      expect(await w.end(GM, 1, 2)).toStrictEqual({ ok: true, ended: true });
    });

    test('is rolled for in secret when the group does not see it, and its lines are the game master’s', async () => {
      const w = await begun({
        tokens: cast().map((token) =>
          token.id === BRAN
            ? { ...dying(token), side: 'neutral' as const, hidden: true, ownerId: null }
            : token,
        ),
      });
      w.dice.naturals.push(15);
      await w.end(ANA, 1, 1);
      await w.end(GM, 1, 2);
      const save = w.dice.requests.at(-1);
      expect(save).toMatchObject({ visibility: 'gm', purpose: 'Salvación contra muerte' });
      const lines = w.combats.events.filter(({ body }) => body.what === 'death_save');
      expect(lines.map(({ visibility }) => visibility)).toStrictEqual(['gm']);
      expect(
        JSON.stringify(w.combats.events.filter(({ visibility }) => visibility === 'all')),
      ).not.toContain(BRAN);
    });

    describe('when the board changes under its save', () => {
      /** The third read of the board is the save's own: the first is the request's and the second the arrival's. */
      const readThird = async (
        change: (board: Awaited<ReturnType<typeof near>>['boards']['board'] | null) => unknown,
      ) => {
        const w = await near();
        w.dice.naturals.push(15, 15);
        await w.end(ANA, 1, 1);
        const load = w.boards.load;
        let reads = 0;
        w.boards.load = async (boardId) => {
          reads += 1;
          const board = await load(boardId);
          return reads === 3 ? (change(board) as typeof board) : board;
        };
        return { w, reply: await w.end(GM, 1, 2) };
      };

      test('is not rolled if the board is gone', async () => {
        const { w, reply } = await readThird(() => null);
        expect(reply).toStrictEqual({ ok: true, ended: false, round: 1, position: 4 });
        expect(w.dice.requests.filter(({ spec }) => spec === '1d20')).toHaveLength(0);
      });

      test('is not rolled if the character is gone', async () => {
        const { w, reply } = await readThird(
          (board) => board && { ...board, tokens: board.tokens.filter(({ id }) => id !== BRAN) },
        );
        expect(reply).toStrictEqual({ ok: true, ended: false, round: 1, position: 4 });
        expect(w.dice.requests.filter(({ spec }) => spec === '1d20')).toHaveLength(0);
      });

      test('is not rolled if the character is up on that read', async () => {
        const { w, reply } = await readThird(
          (board) =>
            board && {
              ...board,
              tokens: board.tokens.map((token) =>
                token.id === BRAN ? { ...token, hpCurrent: 4 } : token,
              ),
            },
        );
        expect(reply).toStrictEqual({ ok: true, ended: false, round: 1, position: 4 });
        expect(w.dice.requests.filter(({ spec }) => spec === '1d20')).toHaveLength(0);
      });
    });

    test('says why when its roll cannot be made, and leaves the turn parked for the next request', async () => {
      const w = await near();
      await w.end(ANA, 1, 1);
      w.dice.failNext('rate_limited');
      expect(await w.end(GM, 1, 2)).toStrictEqual({ ok: false, error: 'rate_limited' });
      expect(w.combats.combat).toMatchObject({ round: 1, position: 3 });
      w.dice.failNext('conflict');
      expect(await w.end(GM, 1, 3)).toStrictEqual({ ok: false, error: 'conflict' });
      w.dice.failNext('unavailable');
      expect(await w.end(GM, 1, 3)).toStrictEqual({ ok: false, error: 'unavailable' });
      w.dice.naturals.push(14);
      expect(await w.end(GM, 1, 3)).toStrictEqual({
        ok: true,
        ended: false,
        round: 1,
        position: 4,
      });
    });

    test('does not hold the turn after a death save that is already made when someone is still dying', async () => {
      const w = await near();
      w.dice.naturals.push(15);
      await w.end(ANA, 1, 1);
      await w.end(GM, 1, 2);
      expect(w.combats.keys).toHaveLength(1);
      const rolled = w.dice.requests.length;
      w.combats.combat = {
        ...(w.combats.combat as NonNullable<typeof w.combats.combat>),
        round: 1,
        position: 3,
      };
      const reply = await w.end(GM, 1, 3);
      expect(reply).toStrictEqual({ ok: true, ended: false, round: 1, position: 4 });
      expect(w.dice.requests.length).toBe(rolled + 1);
      expect(w.token(BRAN).deathSaves.successes).toBe(1);
    });

    test('stops after the passes it may make and the next request carries on from there', async () => {
      const w = await begun(
        {
          passLimit: 1,
          tokens: cast().map((token) =>
            token.id === BRAN || token.id === ARIA ? dying(token) : token,
          ),
          naturals: [15, 10, 20, 5, 12, 12],
        },
        [ARIA, BRAN, GOB1, ORC],
      );
      expect(await w.end(GM, 1, 1)).toStrictEqual({
        ok: true,
        ended: false,
        round: 1,
        position: 2,
      });
      expect(await w.end(GM, 1, 2)).toStrictEqual({
        ok: true,
        ended: false,
        round: 1,
        position: 3,
      });
      expect(await w.end(GM, 1, 3)).toStrictEqual({
        ok: true,
        ended: false,
        round: 1,
        position: 4,
      });
      expect(w.token(ARIA).deathSaves.successes).toBe(1);
      expect(w.token(BRAN).deathSaves.successes).toBe(1);
    });
  });

  describe('the end of the combat', () => {
    test('comes when no foe is left on its feet, and says why', async () => {
      const w = await begun();
      for (const id of FOES) w.token(id).hpCurrent = 0;
      expect(await w.end(ANA, 1, 1)).toStrictEqual({ ok: true, ended: true });
      expect(w.combats.combat).toBeNull();
      const last = w.combats.events.at(-1);
      expect(last).toMatchObject({
        kind: 'combat',
        visibility: 'all',
        body: { step: 'end', round: 1, reason: 'no_foes' },
      });
      expect(await w.end(ANA, 1, 1)).toStrictEqual({ ok: false, error: 'no_combat' });
    });

    test('does not come while a foe that the party cannot see is standing', async () => {
      const w = await begun(
        {
          tokens: cast().map((token) =>
            token.id === SHADE ? { ...token, visibleToParty: false } : token,
          ),
          naturals: [20, 10, 15, 5, 1],
        },
        [ARIA, BRAN, GOB1, GOB2, ORC, SHADE],
      );
      for (const id of FOES) w.token(id).hpCurrent = 0;
      expect(await w.end(ANA, 1, 1)).toMatchObject({ ok: true, ended: false });
    });

    test('goes on round after round when only a foe can act', async () => {
      const w = await begun();
      for (const id of [ARIA, BRAN]) {
        Object.assign(w.token(id), {
          hpCurrent: 0,
          deathSaves: { successes: 0, failures: 3, stable: false },
        });
      }
      w.token(GOB1).hpCurrent = 0;
      w.token(GOB2).hpCurrent = 0;
      expect(await w.end(ANA, 1, 1)).toStrictEqual({
        ok: true,
        ended: false,
        round: 1,
        position: 4,
      });
      expect(await w.end(GM, 1, 4)).toStrictEqual({
        ok: true,
        ended: false,
        round: 2,
        position: 4,
      });
      expect(await w.end(GM, 2, 4)).toStrictEqual({
        ok: true,
        ended: false,
        round: 3,
        position: 4,
      });
    });

    test('ends when nobody at all can act', async () => {
      const w = await begun();
      for (const id of [ARIA, BRAN]) {
        Object.assign(w.token(id), {
          hpCurrent: 0,
          deathSaves: { successes: 0, failures: 3, stable: false },
        });
      }
      for (const id of FOES) w.token(id).hpCurrent = 0;
      expect(await w.end(GM, 1, 1)).toStrictEqual({ ok: true, ended: true });
    });
  });

  test('lets the game master end a turn whose creatures have all left the board', async () => {
    const w = await begun();
    w.boards.board.tokens = w.boards.board.tokens.filter(({ id }) => id !== ARIA);
    expect(await w.end(ANA, 1, 1)).toStrictEqual({ ok: false, error: 'not_your_turn' });
    expect(await w.end(GM, 1, 1)).toStrictEqual({ ok: true, ended: false, round: 1, position: 2 });
  });

  test('says there is no combat when its board cannot be read', async () => {
    const w = await begun();
    (w.combats.combat as { boardId: string }).boardId = 'b0000000-0000-4000-8000-0000000000ee';
    expect(await w.end(GM, 1, 1)).toStrictEqual({ ok: false, error: 'no_combat' });
  });

  /** Aria is at 0 in her own turn, so ending it begins with her death save. */
  async function fallen(naturals: number[], others: string[] = []) {
    const w = await begun({ naturals: [...NATURALS, ...naturals] });
    for (const id of [ARIA, ...others]) w.token(id).hpCurrent = 0;
    return w;
  }

  test('keeps the turn of a character that comes round on its save', async () => {
    const w = await fallen([20]);
    expect(await w.end(GM, 1, 1)).toStrictEqual({ ok: true, ended: false, round: 1, position: 1 });
    expect(w.token(ARIA).hpCurrent).toBe(1);
  });

  test('writes the save and what came of it for everybody, and no sheet unless it comes round', async () => {
    const w = await fallen([12]);
    w.token(ARIA).deathSaves = { successes: 2, failures: 0, stable: false };
    const apply = w.combats.apply;
    const sheets: unknown[] = [];
    w.combats.apply = async (input) => {
      sheets.push(input.sheets);
      return apply(input);
    };
    const before = w.combats.events.length;
    await w.end(GM, 1, 1);
    expect(
      w.combats.events
        .slice(before, before + 2)
        .map(({ kind, visibility, body }) => [kind, visibility, body.what]),
    ).toStrictEqual([
      ['combat_roll', 'all', 'death_save'],
      ['combat_effect', 'all', 'stable'],
    ]);
    expect(sheets).toStrictEqual([[]]);
  });

  test('gives up on a save after two boards that moved under it', async () => {
    const w = await fallen([12]);
    let tries = 0;
    w.combats.apply = async () => {
      tries += 1;
      return { applied: false, reason: 'stale' };
    };
    expect(await w.end(GM, 1, 1)).toStrictEqual({ ok: false, error: 'unavailable' });
    expect(tries).toBe(2);
  });

  test('leaves the turn where somebody else took it while the save was made', async () => {
    const w = await fallen([12], [BRAN]);
    w.combats.apply = async () => {
      (w.combats.combat as { position: number }).position = 3;
      return { applied: false, reason: 'turn_moved' };
    };
    expect(await w.end(GM, 1, 1)).toStrictEqual({ ok: true, ended: false, round: 1, position: 3 });
    expect(w.dice.requests).toHaveLength(NATURALS.length + 1);
  });

  test('leaves the turn where somebody else took it while it was passed', async () => {
    const w = await begun();
    w.token(BRAN).hpCurrent = 0;
    w.combats.advance = async () => {
      (w.combats.combat as { position: number }).position = 3;
      return { ok: false, reason: 'turn_moved' };
    };
    expect(await w.end(GM, 1, 1)).toStrictEqual({ ok: true, ended: false, round: 1, position: 3 });
    expect(w.dice.requests).toHaveLength(NATURALS.length);
  });

  test('goes a whole round over the dying to come back to the one creature that can act', async () => {
    const w = await begun({ naturals: [20, 15, 5, 12, 12] }, [ARIA, BRAN, ORC]);
    (w.combats.combat as { position: number }).position = 3;
    for (const id of [ARIA, BRAN]) w.token(id).hpCurrent = 0;
    expect(await w.end(GM, 1, 3)).toStrictEqual({ ok: true, ended: false, round: 2, position: 3 });
  });
});
