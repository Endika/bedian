import { describe, expect, test, vi } from 'vitest';
import type {
  Ending,
  EndingError,
  EndingOutcome,
} from '../../../../src/application/campaign/play/EndingGateway';
import {
  endAdventure,
  proposedEnding,
  proposeEnding,
} from '../../../../src/application/campaign/play/endAdventure';
import type { Monster } from '../../../../src/domain/rules/RuleProfile';
import { createFakeProfiles } from '../../../fakes/fakeProfiles';

const party = [
  { name: 'Kaela', level: 1 },
  { name: 'Bren', level: 2 },
];
const profile = {
  encounterXpBudget: [
    { low: 1, moderate: 75, high: 9 },
    { low: 1, moderate: 150, high: 9 },
  ],
};

describe('what is suggested', () => {
  test('is the worth of every creature shared out, and an encounter of their level for finishing', () => {
    const xpOf = new Map([
      ['wolf', 50],
      ['ogre', 451],
    ]);
    const beaten = ['wolf', 'wolf', 'ogre', 'stranger'];
    expect(proposedEnding({ party, beaten }, xpOf, profile)).toStrictEqual({
      party: ['Kaela', 'Bren'],
      beaten: 4,
      forCreatures: 275,
      forFinishing: 150,
    });
  });

  test('is nothing for finishing past the levels the rules know', () => {
    const high = [{ name: 'Kaela', level: 9 }];
    expect(proposedEnding({ party: high, beaten: [] }, new Map(), profile)).toMatchObject({
      forCreatures: 0,
      forFinishing: 0,
    });
  });
});

const gateway = (
  read: { ok: true; value: Ending } | { ok: false; error: EndingError },
  ended: { ok: true; value: EndingOutcome } | { ok: false; error: EndingError } = read as never,
) => ({ read: vi.fn(async () => read), end: vi.fn(async () => ended) });

const monster = vi.fn(async (id: string) =>
  id === 'wolf' ? ({ id, challenge: { xp: 50 } } as Monster) : null,
);

const propose = (ending: ReturnType<typeof gateway>, profiles = createFakeProfiles()) =>
  proposeEnding({ ending, profiles, compendium: { monster } }, 'c1');

describe('proposing the end', () => {
  test('reads each kind of creature once, and takes one the bestiary does not have as worth nothing', async () => {
    monster.mockClear();
    const ending = gateway({
      ok: true,
      value: { ended: false, party, beaten: ['wolf', 'wolf', 'mine'] },
    });
    expect(await propose(ending)).toMatchObject({
      ok: true,
      value: { beaten: 3, forCreatures: 50, forFinishing: 150 },
    });
    expect(ending.read).toHaveBeenCalledWith('c1');
    expect(monster.mock.calls).toStrictEqual([['wolf'], ['mine']]);
  });

  test.each([
    [{ ok: true, value: { ended: true, party, beaten: [] } }, /ya está terminada/],
    [{ ok: true, value: { ended: false, party: [], beaten: [] } }, /ningún personaje/],
    [{ ok: false, error: 'forbidden' }, /^Solo quien dirige/],
    [{ ok: false, error: 'not_ready' }, /aún no está disponible/],
    [{ ok: false, error: 'network' }, /conex/],
    [{ ok: false, error: 'unknown' }, /./],
  ] as const)('says why it cannot end now (%o)', async (read, message) => {
    expect(await propose(gateway(read))).toStrictEqual({
      ok: false,
      message: expect.stringMatching(message),
    });
  });

  test('says so when the rules cannot be read', async () => {
    const profiles = createFakeProfiles();
    profiles.failNext();
    const ending = gateway({ ok: true, value: { ended: false, party, beaten: [] } });
    expect(await propose(ending, profiles)).toStrictEqual({
      ok: false,
      message: expect.stringMatching(/conex/),
    });
  });
});

describe('ending it', () => {
  const end = async (value: EndingOutcome) => {
    const ending = gateway({ ok: false, error: 'unknown' }, { ok: true, value });
    const summarise = vi.fn(async () => ({ ok: true, value: 'ready' }) as const);
    const said = await endAdventure({ ending, sessions: { summarise } }, 'c1', 300);
    expect(ending.end).toHaveBeenCalledWith('c1', 300);
    return { said, summarise };
  };

  test('has the summary of the session it closed written', async () => {
    const { said, summarise } = await end({ kind: 'done', session: 4 });
    expect(said).toBeNull();
    expect(summarise.mock.calls).toStrictEqual([['c1', 4, false]]);
  });

  test('asks for none when no session was open', async () => {
    const { said, summarise } = await end({ kind: 'done', session: null });
    expect(said).toBeNull();
    expect(summarise).not.toHaveBeenCalled();
  });

  test('says why it did not end', async () => {
    expect((await end({ kind: 'already_ended' })).said).toMatch(/ya está terminada/);
    expect((await end({ kind: 'combat_running' })).said).toMatch(/combate en marcha/);
    const refused = gateway({ ok: false, error: 'forbidden' });
    const summarise = vi.fn();
    expect(await endAdventure({ ending: refused, sessions: { summarise } }, 'c1', 1)).toMatch(
      /^Solo quien dirige/,
    );
    expect(summarise).not.toHaveBeenCalled();
  });
});
