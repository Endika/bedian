import { describe, expect, test } from 'vitest';
import { webCryptoSha256 } from '../../../src/application/dice/verifyCommitment';
import { COMBAT_BODIES } from '../../../src/application/gamelog/combatEvents';
import { createCombatBegin, MAX_GROUPS } from '../../../src/server/combat/startHandler';
import { sequenceRng } from '../../fakes/sequenceRng';
import { boardToken } from '../board/boardFixtures';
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
  LIA,
  ORC,
  SHADE,
  world,
} from './world';

const start = (extra: object = {}) => ({
  campaignId: CAMPAIGN,
  requestKey: KEY,
  tokenIds: [ARIA, BRAN, GOB1, GOB2, ORC],
  ...extra,
});

describe('starting a combat', () => {
  test('is the game master’s alone', async () => {
    const { start: begin, combats } = world();
    expect(await begin(ANA, start())).toStrictEqual({ ok: false, error: 'forbidden' });
    expect(await begin('stranger', start())).toStrictEqual({
      ok: false,
      error: 'campaign_not_found',
    });
    expect(combats.combat).toBeNull();
  });

  test('refuses a request that is not one', async () => {
    const { start: begin } = world();
    expect(await begin(GM, { campaignId: CAMPAIGN })).toStrictEqual({
      ok: false,
      error: 'invalid_request',
    });
  });

  test('says there is no campaign when the campaign cannot be read', async () => {
    const { start: begin, combats } = world();
    combats.campaignOf = async () => null;
    expect(await begin(GM, start())).toStrictEqual({ ok: false, error: 'campaign_not_found' });
  });

  test('says it cannot for a profile the server does not play', async () => {
    const { start: begin, combats } = world();
    combats.campaign.profileId = 'house';
    expect(await begin(GM, start())).toStrictEqual({ ok: false, error: 'unavailable' });
  });

  test('begins nothing for a profile the server does not play, whoever asks', async () => {
    const w = world();
    w.combats.campaign.profileId = 'house';
    const begin = createCombatBegin({
      store: w.boards,
      combats: w.combats,
      fighters: w.fighters,
      seats: w.seats,
      combatFor: () => null,
      roller: w.dice.roller,
      rng: sequenceRng([0]),
      sha256: webCryptoSha256,
    });
    const reply = await begin({ actor: { kind: 'ai_gm' }, startedBy: null }, w.combats.campaign, {
      ...start(),
      surprised: [],
    });
    expect(reply).toStrictEqual({ ok: false, error: 'unavailable' });
    expect(w.combats.combat).toBeNull();
  });

  test('needs the active board of the campaign', async () => {
    const { start: begin, combats } = world();
    combats.campaign.activeBoardId = null;
    expect(await begin(GM, start())).toStrictEqual({ ok: false, error: 'board_not_found' });
    combats.campaign.activeBoardId = 'b0000000-0000-4000-8000-0000000000ff';
    expect(await begin(GM, start())).toStrictEqual({ ok: false, error: 'board_not_found' });
  });

  test('refuses a token that is not on the board', async () => {
    const { start: begin } = world();
    const reply = await begin(
      GM,
      start({ tokenIds: [ARIA, 'a0000000-0000-4000-8000-0000000000aa', ORC] }),
    );
    expect(reply).toStrictEqual({ ok: false, error: 'token_not_found' });
  });

  test('refuses a creature that has fallen, and one that is dead, instead of leaving it out', async () => {
    const down = world({ naturals: [10, 10] });
    down.token(GOB1).hpCurrent = 0;
    expect(await down.start(GM, start())).toStrictEqual({ ok: false, error: 'token_down' });
    const dead = world();
    Object.assign(dead.token(ARIA), {
      hpCurrent: 0,
      deathSaves: { successes: 0, failures: 3, stable: false },
    });
    expect(await dead.start(GM, start())).toStrictEqual({ ok: false, error: 'token_down' });
    expect(down.combats.combat).toBeNull();
    expect(down.dice.requests).toHaveLength(0);
  });

  test('needs a foe on its feet', async () => {
    const { start: begin, dice } = world();
    expect(await begin(GM, start({ tokenIds: [ARIA, BRAN] }))).toStrictEqual({
      ok: false,
      error: 'no_foes',
    });
    expect(dice.requests).toHaveLength(0);
  });

  test('a foe that is only neutral or hidden among the ones named does not count, but a hidden foe does', async () => {
    const neutral = world({
      tokens: [
        ...cast(),
        boardToken({
          id: 'a0000000-0000-4000-8000-0000000000b1',
          side: 'neutral',
          ownerId: null,
          label: 'Mula',
        }),
      ],
    });
    expect(
      await neutral.start(GM, start({ tokenIds: [ARIA, 'a0000000-0000-4000-8000-0000000000b1'] })),
    ).toStrictEqual({ ok: false, error: 'no_foes' });
    const hidden = world({ naturals: [10, 10] });
    const reply = await hidden.start(GM, start({ tokenIds: [ARIA, SHADE] }));
    expect(reply.ok).toBe(true);
  });

  test('refuses too many groups before it rolls anything', async () => {
    const many = Array.from({ length: MAX_GROUPS + 1 }, (_, n) =>
      boardToken({
        id: `a0000000-0000-4000-8000-0000000001${String(n).padStart(2, '0')}`,
        side: 'foe',
        ownerId: null,
        label: `Bicho ${n}`,
        hpCurrent: 3,
        hpMax: 3,
      }),
    );
    const { start: begin, dice } = world({ tokens: many });
    const reply = await begin(GM, start({ tokenIds: many.map(({ id }) => id) }));
    expect(reply).toStrictEqual({ ok: false, error: 'too_many_groups' });
    expect(dice.requests).toHaveLength(0);
    const exactly = world({ tokens: many.slice(0, MAX_GROUPS), naturals: many.map(() => 5) });
    expect(
      (await exactly.start(GM, start({ tokenIds: many.slice(0, MAX_GROUPS).map(({ id }) => id) })))
        .ok,
    ).toBe(true);
    expect(exactly.dice.requests).toHaveLength(MAX_GROUPS);
  });

  test('rolls once for identical creatures and once for each other creature, as the owner', async () => {
    const w = world({ naturals: [9, 14, 12, 3] });
    w.fighters.fighters.set(ARIA, { initiativeModifier: 3, attacksPerAction: 1 });
    const reply = await w.start(GM, start());
    expect(
      w.dice.requests.map(({ spec, rollerId, campaignId }) => [spec, rollerId, campaignId]),
    ).toStrictEqual([
      ['1d20+3', 'owner', CAMPAIGN],
      ['1d20+0', 'owner', CAMPAIGN],
      ['1d20+0', 'owner', CAMPAIGN],
      ['1d20+0', 'owner', CAMPAIGN],
    ]);
    expect(w.dice.requests.map(({ purpose }) => purpose)).toStrictEqual([
      'Iniciativa de Aria',
      'Iniciativa de Bran',
      'Iniciativa de Goblin',
      'Iniciativa de Orco',
    ]);
    expect(w.dice.requests.every(({ visibility }) => visibility === 'public')).toBe(true);
    expect(new Set(w.dice.requests.map(({ requestKey }) => requestKey)).size).toBe(4);
    expect(reply.ok).toBe(true);
  });

  test('rolls with no modifier a creature the fighters know nothing of', async () => {
    const w = world({ naturals: [10, 10, 10, 10] });
    w.fighters.of = async () => new Map();
    await w.start(GM, start());
    expect(w.dice.requests.map(({ spec }) => spec)).toStrictEqual(Array(4).fill('1d20+0'));
  });

  test('puts the groups in order and gives identical creatures one slot', async () => {
    const w = world({ naturals: [9, 14, 12, 3] });
    w.fighters.fighters.set(ARIA, { initiativeModifier: 3, attacksPerAction: 1 });
    const reply = await w.start(GM, start());
    const combat = w.combats.combat;
    expect(
      combat?.combatants.map(({ tokenId, position, initiative, initiativeBonus }) => [
        tokenId,
        position,
        initiative,
        initiativeBonus,
      ]),
    ).toStrictEqual([
      [BRAN, 1, 14, 0],
      [ARIA, 2, 12, 3],
      [GOB1, 3, 12, 0],
      [GOB2, 3, 12, 0],
      [ORC, 4, 3, 0],
    ]);
    expect(reply).toStrictEqual({
      ok: true,
      combatId: combat?.id,
      ended: false,
      round: 1,
      position: 1,
    });
  });

  test('breaks a tie by the modifier, then by the party, then by the draw', async () => {
    const w = world({ naturals: [10, 10, 10, 10], ties: [7, 7, 9, 2] });
    w.fighters.fighters.set(ARIA, { initiativeModifier: 0, attacksPerAction: 1 });
    await w.start(GM, start({ tokenIds: [ARIA, BRAN, GOB1, ORC] }));
    expect(w.combats.combat?.combatants.map(({ tokenId }) => tokenId)).toStrictEqual([
      ARIA,
      BRAN,
      GOB1,
      ORC,
    ]);
  });

  test('leaves apart identical creatures of another side or a surprise of their own', async () => {
    const tokens = cast().map((token) =>
      token.id === GOB2 ? { ...token, side: 'neutral' as const } : token,
    );
    const w = world({ tokens, naturals: [10, 10, 10, 10, 10] });
    await w.start(GM, start({ surprised: [ORC] }));
    expect(new Set(w.combats.combat?.combatants.map(({ position }) => position)).size).toBe(5);
    const apart = world({ naturals: [10, 10, 10, 10, 10] });
    await apart.start(GM, start({ surprised: [GOB2] }));
    expect(new Set(apart.combats.combat?.combatants.map(({ position }) => position)).size).toBe(5);
  });

  test('leaves a disguised creature apart from its own kind, which would give it away', async () => {
    const tokens = cast().map((token) =>
      token.id === GOB2
        ? { ...token, cover: { label: 'Mercader', side: 'neutral' as const, portrait: null } }
        : token,
    );
    const w = world({ tokens, naturals: [10, 10, 10, 10, 10] });
    await w.start(GM, start());
    expect(new Set(w.combats.combat?.combatants.map(({ position }) => position)).size).toBe(5);
  });

  test('rolls a surprised creature with disadvantage and says so in the line', async () => {
    const w = world({ naturals: [10, 10, 10, 10] });
    await w.start(GM, start({ surprised: [ORC] }));
    const specs = w.dice.requests.map(({ spec }) => spec);
    expect(specs).toContain('2d20kl1+0');
    const line = w.combats.events.find(({ body }) => body.surprised === true);
    expect(line?.body).toMatchObject({ what: 'initiative', surprised: true });
    expect(w.combats.combat?.combatants.find(({ tokenId }) => tokenId === ORC)?.surprised).toBe(
      true,
    );
  });

  test('decides who plays each creature: a companion by its seat, a person’s own, the rest the game master', async () => {
    const w = world({ naturals: [10, 10, 10, 10, 10, 10] });
    w.seats.cast.set('ch-lia', { seatId: 'a0000000-0000-4000-8000-0000000000f1', ai: true });
    w.seats.cast.set('ch-aria', { seatId: 'a0000000-0000-4000-8000-0000000000f2', ai: false });
    await w.start(GM, start({ tokenIds: [ARIA, LIA, GOB1, GOB2, ORC] }));
    const by = Object.fromEntries(
      (w.combats.combat?.combatants ?? []).map(({ tokenId, controller, seatId }) => [
        tokenId,
        [controller, seatId],
      ]),
    );
    expect(by).toStrictEqual({
      [ARIA]: ['player', null],
      [LIA]: ['companion', 'a0000000-0000-4000-8000-0000000000f1'],
      [GOB1]: ['gm', null],
      [GOB2]: ['gm', null],
      [ORC]: ['gm', null],
    });
    const free = world({
      naturals: [10, 10],
      tokens: [
        ...cast(),
        boardToken({
          id: 'a0000000-0000-4000-8000-0000000000b2',
          ownerId: null,
          characterId: null,
          label: 'Mula',
        }),
      ],
    });
    await free.start(GM, start({ tokenIds: ['a0000000-0000-4000-8000-0000000000b2', ORC] }));
    expect(free.combats.combat?.combatants.map(({ controller }) => controller)).toStrictEqual([
      'gm',
      'gm',
    ]);
  });

  test('is begun by the person, and starts the combat at the first slot with the lines that open it', async () => {
    const w = world({ naturals: [20, 1, 5, 6] });
    const reply = await w.start(GM, start());
    const person = { kind: 'person', userId: GM };
    expect(
      w.combats.events.every(({ actor }) => JSON.stringify(actor) === JSON.stringify(person)),
    ).toBe(true);
    const combatId = w.combats.combat?.id;
    expect(
      w.combats.events.map(({ kind, body }) => [
        kind,
        body.step ?? body.what,
        body.round ?? body.total,
      ]),
    ).toStrictEqual([
      ['combat', 'start', 1],
      ['combat_roll', 'initiative', 20],
      ['combat_roll', 'initiative', 6],
      ['combat_roll', 'initiative', 5],
      ['combat_roll', 'initiative', 1],
      ['combat', 'round', 1],
      ['combat', 'turn', 1],
    ]);
    expect(w.combats.events[0]?.body).toStrictEqual({
      combat_id: combatId,
      step: 'start',
      round: 1,
    });
    expect(w.combats.events[6]?.body).toStrictEqual({
      combat_id: combatId,
      step: 'turn',
      round: 1,
      who: { token_id: ARIA, name: 'Aria' },
    });
    expect(reply).toMatchObject({ ok: true, combatId });
  });

  test('writes lines the readers of the web know', async () => {
    const w = world({ naturals: [20, 1, 5, 6, 2] });
    await w.start(
      GM,
      start({ tokenIds: [ARIA, BRAN, GOB1, GOB2, ORC, SHADE], surprised: [SHADE] }),
    );
    expect(w.combats.events.length).toBeGreaterThan(6);
    for (const { kind, body } of w.combats.events) {
      const read = COMBAT_BODIES[kind];
      expect(read, kind).toBeDefined();
      expect(() => read?.(body), JSON.stringify(body)).not.toThrow();
    }
  });

  test('names a group once, with how many it is, to the one that sees them all, and fewer to the group', async () => {
    const tokens = cast().map((token) =>
      token.id === GOB2 ? { ...token, visibleToParty: false } : token,
    );
    const w = world({ tokens, naturals: [10, 10, 10, 10] });
    await w.start(GM, start());
    const lines = w.combats.events.filter(
      ({ body }) =>
        body.what === 'initiative' && (body.who as { token_id: string } | null)?.token_id === GOB1,
    );
    expect(
      lines.map(({ visibility, body }) => [visibility, body.group, typeof body.twin]),
    ).toStrictEqual([
      ['gm', 2, 'string'],
      ['all', undefined, 'string'],
    ]);
    expect(lines[0]?.body.twin).toBe(lines[1]?.body.twin);
  });

  test('says in the roll of a disguised creature what the group sees and the truth to the game master', async () => {
    const tokens = cast().map((token) =>
      token.id === ORC
        ? { ...token, cover: { label: 'Mercader', side: 'neutral' as const, portrait: null } }
        : token,
    );
    const w = world({ tokens, naturals: [10, 10, 10] });
    await w.start(GM, start({ tokenIds: [ARIA, ORC] }));
    expect(w.dice.requests.map(({ purpose }) => purpose)).toStrictEqual([
      'Iniciativa de Aria',
      'Iniciativa de Mercader',
    ]);
    const lines = w.combats.events.filter(
      ({ body }) =>
        body.what === 'initiative' && (body.who as { token_id: string }).token_id === ORC,
    );
    expect(
      lines.map(({ visibility, body }) => [visibility, (body.who as { name: string }).name]),
    ).toStrictEqual([
      ['gm', 'Orco'],
      ['all', 'Mercader'],
    ]);
  });

  test('rolls a creature the group does not see for the game master alone and leaves it out of the group’s record', async () => {
    const tokens = cast().map((token) =>
      token.id === SHADE ? { ...token, visibleToParty: false } : token,
    );
    const w = world({ tokens, naturals: [10, 10] });
    await w.start(GM, start({ tokenIds: [ARIA, SHADE] }));
    const hidden = w.dice.requests.filter(({ visibility }) => visibility === 'gm');
    expect(hidden.map(({ purpose }) => purpose)).toStrictEqual(['Iniciativa']);
    const lines = w.combats.events.filter(({ body }) => body.what === 'initiative');
    expect(lines.map(({ visibility }) => visibility).sort()).toStrictEqual(['all', 'gm']);
    const forGroup = JSON.stringify(
      w.combats.events.filter(({ visibility }) => visibility === 'all'),
    );
    expect(forGroup).not.toContain(SHADE);
    expect(forGroup).not.toContain('Sombra');
  });

  test('says rate limited, and starts nothing, when the dice run out half way', async () => {
    const w = world({ naturals: [10, 10, 10, 10] });
    w.dice.failNext('rate_limited');
    expect(await w.start(GM, start())).toStrictEqual({ ok: false, error: 'rate_limited' });
    expect(w.combats.combat).toBeNull();
    expect(await w.start(GM, start())).toMatchObject({ ok: true });
  });

  test('asked again after it began, answers the same combat instead of a second one', async () => {
    const w = world({ naturals: [20, 1, 5, 6] });
    const first = await w.start(GM, start());
    const events = w.combats.events.length;
    const again = await w.start(GM, start());
    expect(again).toStrictEqual(first);
    expect(w.combats.events).toHaveLength(events);
    expect(
      await w.start(GM, start({ requestKey: 'e0000000-0000-4000-8000-0000000000aa' })),
    ).toStrictEqual({
      ok: false,
      error: 'combat_running',
    });
  });

  test('passes on when the first slot cannot act, and settles a dying character first', async () => {
    const tokens = cast().map((token) =>
      token.id === ARIA
        ? { ...token, hpCurrent: 0, deathSaves: { successes: 0, failures: 0, stable: true } }
        : token,
    );
    const w = world({ tokens, naturals: [20, 10, 5] });
    const reply = await w.start(GM, start({ tokenIds: [ARIA, BRAN, ORC] }));
    expect(reply).toMatchObject({ ok: true, round: 1, position: 2 });
    expect(w.combats.events.filter(({ body }) => body.step === 'turn')).toHaveLength(1);
  });

  test('says the rest of the story when the begin is refused', async () => {
    const w = world({ naturals: [10, 10, 10, 10] });
    w.combats.campaign.activeBoardId = w.boards.board.id;
    w.combats.begin = async () => ({ ok: false, error: 'not_active_board' });
    expect(await w.start(GM, start())).toStrictEqual({ ok: false, error: 'not_active_board' });
  });

  test('says unavailable when the combat that began cannot be read back', async () => {
    const w = world({ naturals: [10, 10, 10, 10] });
    const begin = w.combats.begin;
    w.combats.begin = async (input) => {
      const done = await begin(input);
      w.combats.combat = null;
      return done;
    };
    expect(await w.start(GM, start())).toStrictEqual({ ok: false, error: 'unavailable' });
  });

  test('rolls in the order of the ids, whatever the order they were named in', async () => {
    const w = world({ naturals: [20, 10, 5] });
    await w.start(GM, start({ tokenIds: [ORC, BRAN, ARIA] }));
    expect(w.dice.requests.map(({ purpose }) => purpose)).toStrictEqual([
      'Iniciativa de Aria',
      'Iniciativa de Bran',
      'Iniciativa de Orco',
    ]);
  });

  test('leaves apart identical creatures that people play, each with its own turn', async () => {
    const tokens = cast().map((token) =>
      token.id === GOB1 || token.id === GOB2
        ? { ...token, side: 'party' as const, ownerId: token.id === GOB1 ? ANA : BEN }
        : token,
    );
    const w = world({ tokens, naturals: [20, 10, 5] });
    await w.start(GM, start({ tokenIds: [GOB1, GOB2, ORC] }));
    expect(
      w.combats.combat?.combatants.map(({ position, controller }) => [position, controller]),
    ).toStrictEqual([
      [1, 'player'],
      [2, 'player'],
      [3, 'gm'],
    ]);
  });

  test('gives the game master a foe that still has an owner', async () => {
    const tokens = cast().map((token) => (token.id === ORC ? { ...token, ownerId: ANA } : token));
    const w = world({ tokens, naturals: [20, 5] });
    await w.start(GM, start({ tokenIds: [ARIA, ORC] }));
    expect(w.combats.combat?.combatants.map(({ controller }) => controller)).toStrictEqual([
      'player',
      'gm',
    ]);
  });

  test('asks for the seats of the characters alone', async () => {
    const w = world({ naturals: [20, 5] });
    const asked: string[] = [];
    const of = w.seats.of;
    w.seats.of = async (campaignId, characterIds) => {
      asked.push(...characterIds);
      return of(campaignId, characterIds);
    };
    await w.start(GM, start({ tokenIds: [ARIA, ORC] }));
    expect(asked).toStrictEqual(['ch-aria']);
  });

  test('draws what breaks a tie that nothing else breaks', async () => {
    const w = world({ naturals: [10, 10, 5], ties: [0, 5, 0] });
    await w.start(GM, start({ tokenIds: [ARIA, BRAN, ORC] }));
    expect(w.combats.combat?.combatants.map(({ tokenId }) => tokenId)).toStrictEqual([
      BRAN,
      ARIA,
      ORC,
    ]);
  });

  test('rolls the death save of a dying character that goes first, and passes its turn', async () => {
    const tokens = cast().map((token) => (token.id === ARIA ? { ...token, hpCurrent: 0 } : token));
    const w = world({ tokens, naturals: [20, 10, 5, 12] });
    const reply = await w.start(GM, start({ tokenIds: [ARIA, BRAN, ORC] }));
    expect(reply).toMatchObject({ ok: true, round: 1, position: 2 });
    expect(w.token(ARIA).deathSaves.successes).toBe(1);
    const turns = w.combats.events.filter(({ body }) => body.step === 'turn');
    expect(turns.map(({ actor }) => actor)).toStrictEqual([
      { kind: 'person', userId: GM },
      { kind: 'person', userId: GM },
    ]);
  });

  test('names a creature with a long name by its first eighty characters, never half of one', async () => {
    const tokens = cast().map((token) =>
      token.id === ARIA ? { ...token, label: '🐉'.repeat(100) } : token,
    );
    const w = world({ tokens, naturals: [20, 5] });
    await w.start(GM, start({ tokenIds: [ARIA, ORC] }));
    expect(w.dice.requests[0]?.purpose).toBe(`Iniciativa de ${'🐉'.repeat(80)}`);
  });
});
