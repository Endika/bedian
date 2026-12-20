import { describe, expect, test } from 'vitest';
import { srdPerception } from '../../../src/domain/mechanics/srd/srdPerception';
import { createNoticeDcHandler } from '../../../src/server/board/noticeDcHandler';
import type { SkillBonusSource } from '../../../src/server/board/ports';
import { BOARD, FOE, HIDDEN_FOE, T1, table } from './boardFixtures';

function setup({
  skills = { of: async () => new Map([['stealth', 5]]) } as SkillBonusSource,
  profile = true,
} = {}) {
  const store = table();
  const handle = createNoticeDcHandler({
    store,
    roles: store,
    perceptionFor: (id) => (profile && id === 'srd-5.2' ? srdPerception : null),
    skills,
  });
  return {
    store,
    set: (user: string, change: Record<string, unknown> = {}) =>
      handle(user, {
        boardId: BOARD,
        tokenId: HIDDEN_FOE,
        version: store.board.version,
        dc: 14,
        ...change,
      }),
    dcOf: (id: string) => store.board.tokens.find((token) => token.id === id)?.noticeDc,
  };
}

describe('setting how hard a token is to notice', () => {
  test('the game master sets it, the version moves and the answer holds every token with it', async () => {
    const { store, set, dcOf } = setup();
    const reply = await set('gm');
    expect(reply).toMatchObject({ ok: true, version: 8 });
    expect(dcOf(HIDDEN_FOE)).toBe(14);
    expect(store.board.version).toBe(8);
    expect(reply.ok && reply.tokens.find((token) => token.id === HIDDEN_FOE)?.noticeDc).toBe(14);
    expect(reply.ok && reply.tokens).toHaveLength(store.board.tokens.length);
    expect(reply.ok && reply.tokens.filter(({ noticeDc }) => noticeDc === 14)).toHaveLength(1);
  });

  test('null takes it away, and that is written when there was one', async () => {
    const { set, dcOf } = setup();
    await set('gm');
    expect(await set('gm', { dc: null, version: 8 })).toMatchObject({ ok: true, version: 9 });
    expect(dcOf(HIDDEN_FOE)).toBeNull();
  });

  test('asking for what the token has writes nothing and keeps the version', async () => {
    const { store, set } = setup();
    await set('gm');
    const writes = store.tokenWrites;
    expect(await set('gm', { version: 8 })).toMatchObject({ ok: true, version: 8 });
    expect(store.tokenWrites).toBe(writes);
    expect(await set('gm', { dc: null, tokenId: FOE })).toMatchObject({ ok: true, version: 8 });
    expect(store.tokenWrites).toBe(writes);
  });

  test('asking for what the token has still answers with every token as the game master sees them', async () => {
    const { store, set } = setup();
    await set('gm');
    const reply = await set('gm', { version: 8 });
    expect(reply.ok && reply.tokens).toHaveLength(store.board.tokens.length);
    expect(reply.ok && reply.tokens.find((token) => token.id === HIDDEN_FOE)?.noticeDc).toBe(14);
  });

  test('a token that does not hide can be given one for when it does', async () => {
    const { set, dcOf } = setup();
    expect(await set('gm', { tokenId: FOE })).toMatchObject({ ok: true });
    expect(dcOf(FOE)).toBe(14);
  });

  test('forgets what was noticed of it', async () => {
    const { store, set } = setup();
    store.marks.push(
      { zoneId: HIDDEN_FOE, tokenId: T1, score: 14, dc: 14, found: true },
      { zoneId: 'losa', tokenId: T1, score: 14, dc: 14, found: true },
    );
    await set('gm');
    expect(store.marks.map(({ zoneId }) => zoneId)).toStrictEqual(['losa']);
  });

  test('"stealth" is the difficulty that its Stealth makes', async () => {
    const asked: unknown[] = [];
    const { set, dcOf } = setup({
      skills: {
        of: async (profile, token) => {
          asked.push([profile, token.monsterId]);
          return new Map([['stealth', 5]]);
        },
      },
    });
    expect(await set('gm', { dc: 'stealth' })).toMatchObject({ ok: true });
    expect(dcOf(HIDDEN_FOE)).toBe(15);
    expect(asked).toStrictEqual([['srd-5.2', null]]);
  });

  test('"stealth" is told as unavailable, and writes nothing, when the sheet cannot be read or the profile is not known', async () => {
    const failing = setup({
      skills: {
        of: async () => {
          throw new Error('sheet unreadable');
        },
      },
    });
    expect(await failing.set('gm', { dc: 'stealth' })).toStrictEqual({
      ok: false,
      error: 'unavailable',
    });
    const unknown = setup({ profile: false });
    expect(await unknown.set('gm', { dc: 'stealth' })).toStrictEqual({
      ok: false,
      error: 'unavailable',
    });
    expect(failing.store.tokenWrites + unknown.store.tokenWrites).toBe(0);
  });

  test('a plain number needs neither the sheet nor the profile', async () => {
    const { set, dcOf } = setup({
      profile: false,
      skills: { of: () => Promise.reject(new Error('no')) },
    });
    expect(await set('gm')).toMatchObject({ ok: true });
    expect(dcOf(HIDDEN_FOE)).toBe(14);
  });

  test('a token of the party never hides, so it has none', async () => {
    const { store, set } = setup();
    expect(await set('gm', { tokenId: T1 })).toStrictEqual({ ok: false, error: 'invalid_request' });
    expect(store.tokenWrites).toBe(0);
  });

  test.each([{ dc: 0 }, { dc: 31 }, { dc: 'x' }, { dc: undefined }, { tokenId: 'x' }])(
    'a request %j that is not well formed is refused',
    async (change) => {
      expect(await setup().set('gm', change)).toStrictEqual({
        ok: false,
        error: 'invalid_request',
      });
    },
  );

  test('a player, and the person who carries a token, are told the board is not there', async () => {
    const { store, set } = setup();
    expect(await set('u1')).toStrictEqual({ ok: false, error: 'board_not_found' });
    expect(await set('nobody')).toStrictEqual({ ok: false, error: 'board_not_found' });
    expect(store.tokenWrites).toBe(0);
  });

  test('a token that is not there, or a board that changed, is refused', async () => {
    const { set } = setup();
    expect(await set('gm', { tokenId: 'a0000000-0000-4000-8000-0000000000ff' })).toStrictEqual({
      ok: false,
      error: 'token_not_found',
    });
    expect(await set('gm', { version: 3 })).toStrictEqual({ ok: false, error: 'stale_version' });
  });

  test.each([
    ['stale', 'stale_version'],
    ['not_found', 'token_not_found'],
    ['unavailable', 'unavailable'],
  ] as const)('a write that fails as %s is told as %s', async (failure, error) => {
    const { store, set } = setup();
    store.failNextWrite(failure);
    expect(await set('gm')).toStrictEqual({ ok: false, error });
  });
});
