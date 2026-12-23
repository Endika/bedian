import { act, cleanup, render, waitFor } from '@testing-library/preact';
import { afterEach, describe, expect, test, vi } from 'vitest';
import type { Services } from '../../../src/application/services';
import { type CombatState, useCombat } from '../../../src/ui/combat/useCombat';
import { ServicesProvider } from '../../../src/ui/services/ServicesProvider';
import {
  combatView,
  createFakeCombat,
  entry,
  type FakeCombat,
} from '../../fakes/fakeCombatGateway';
import { createFakeTableEvents } from '../../fakes/fakeTableEvents';

const CAMPAIGN = 'c0000000-0000-4000-8000-000000000001';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const mine = combatView([entry({ position: 3, current: true, mine: true })], { round: 5 });

function mount(combat: FakeCombat, viewer: string | null = 'party') {
  const tableEvents = createFakeTableEvents();
  const seen: { state: CombatState | null } = { state: null };
  const passed = vi.fn();
  let keys = 0;
  function Probe({ as }: { as: string | null }) {
    seen.state = useCombat(CAMPAIGN, as, passed, () => `key-${++keys}`);
    return null;
  }
  const services = { combat, tableEvents } as unknown as Services;
  const tree = (as: string | null) => (
    <ServicesProvider services={services}>
      <Probe as={as} />
    </ServicesProvider>
  );
  const view = render(tree(viewer));
  return { seen, passed, tableEvents, view, show: (as: string | null) => view.rerender(tree(as)) };
}

const settle = () => act(async () => {});
const asked = (combat: FakeCombat) => combat.calls.filter((call) => call.startsWith('view:'));

describe('the view', () => {
  test('is none when there is no combat, and is what the server tells the viewer otherwise', async () => {
    const none = mount(createFakeCombat());
    await settle();
    expect(none.seen.state?.view).toBeNull();
    const combat = createFakeCombat(mine);
    const { seen } = mount(combat);
    await waitFor(() => expect(seen.state?.view).toStrictEqual(mine));
    expect(combat.calls).toStrictEqual(['view:party']);
  });

  test('is asked again as the new viewer, and the old answer is not kept as theirs', async () => {
    const combat = createFakeCombat(mine);
    const truth = combatView([entry({ label: 'Goblin' })]);
    combat.views.set('gm', truth);
    const { seen, show } = mount(combat);
    await waitFor(() => expect(seen.state?.view).toStrictEqual(mine));
    show('gm');
    await waitFor(() => expect(seen.state?.view).toStrictEqual(truth));
  });

  test('is none, with no error, where the function is not there', async () => {
    const combat = createFakeCombat(mine);
    combat.failure = 'unavailable';
    const { seen } = mount(combat);
    await settle();
    expect(asked(combat)).toHaveLength(1);
    expect(seen.state).toMatchObject({ view: null, error: null, busy: false });
  });
});

describe('the notices', () => {
  test('keep only one request in flight, and ask once more after it for what came meanwhile', async () => {
    const combat = createFakeCombat();
    combat.hold = true;
    const { tableEvents } = mount(combat);
    await waitFor(() => expect(asked(combat)).toHaveLength(1));
    tableEvents.emit(CAMPAIGN, { kind: 'combat' });
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(asked(combat)).toHaveLength(1);
    combat.hold = false;
    await act(async () => combat.held.shift()?.());
    await waitFor(() => expect(asked(combat)).toHaveLength(2));
  });

  test('never let a late answer for a viewer the person left replace the newer one', async () => {
    const combat = createFakeCombat(mine);
    const truth = combatView([entry({ label: 'Goblin' })]);
    combat.views.set('gm', truth);
    combat.hold = true;
    const { seen, show } = mount(combat);
    await waitFor(() => expect(asked(combat)).toHaveLength(1));
    show('gm');
    await act(async () => combat.held.shift()?.());
    await waitFor(() => expect(asked(combat)).toHaveLength(2));
    expect(seen.state?.view).toBeNull();
    await act(async () => combat.held.shift()?.());
    await waitFor(() => expect(seen.state?.view).toStrictEqual(truth));
    expect(asked(combat)).toStrictEqual(['view:party', 'view:gm']);
  });
});

describe('ending the turn', () => {
  test('sends the turn the person saw, and asks for the combat again', async () => {
    const combat = createFakeCombat(mine);
    const { seen } = mount(combat);
    await waitFor(() => expect(seen.state?.view).not.toBeNull());
    await act(async () => seen.state?.endTurn());
    expect(combat.calls).toContain('end-turn:5:3:key-1');
    expect(asked(combat)).toHaveLength(2);
    expect(seen.state).toMatchObject({ busy: false, error: null });
  });

  test('says in Spanish what went wrong, and asks again with the same key until it works', async () => {
    const combat = createFakeCombat(mine);
    const { seen } = mount(combat);
    await waitFor(() => expect(seen.state?.view).not.toBeNull());
    combat.failure = 'not_your_turn';
    await act(async () => seen.state?.endTurn());
    expect(seen.state?.error).toBe('No es tu turno.');
    await act(async () => seen.state?.endTurn());
    combat.failure = null;
    await act(async () => seen.state?.endTurn());
    await act(async () => seen.state?.endTurn());
    expect(combat.calls.filter((call) => call.startsWith('end-turn'))).toStrictEqual([
      'end-turn:5:3:key-1',
      'end-turn:5:3:key-1',
      'end-turn:5:3:key-1',
      'end-turn:5:3:key-2',
    ]);
    expect(seen.state?.error).toBeNull();
  });

  test('is one at a time', async () => {
    const combat = createFakeCombat(mine);
    const { seen } = mount(combat);
    await waitFor(() => expect(seen.state?.view).not.toBeNull());
    let release = () => {};
    combat.endTurn = () =>
      new Promise((resolve) => {
        release = () => resolve({ ok: true, value: { ended: true } });
      });
    let first: Promise<void> | undefined;
    act(() => {
      first = seen.state?.endTurn();
    });
    await waitFor(() => expect(seen.state?.busy).toBe(true));
    await act(async () => seen.state?.endTurn());
    release();
    await act(async () => first);
    expect(seen.state?.busy).toBe(false);
  });
});

describe('the safety poll', () => {
  test('asks now and then while the table is on screen', async () => {
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'],
    });
    const combat = createFakeCombat();
    mount(combat);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });
    expect(asked(combat)).toHaveLength(1);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(asked(combat)).toHaveLength(2);
  });
});

describe('the next turn', () => {
  test('is asked for by the screen that ended one, only when the server took it', async () => {
    const combat = createFakeCombat(mine);
    const { seen, passed } = mount(combat);
    await waitFor(() => expect(seen.state?.view).not.toBeNull());
    combat.failure = 'not_your_turn';
    await act(async () => seen.state?.endTurn());
    expect(passed).not.toHaveBeenCalled();
    combat.failure = null;
    await act(async () => seen.state?.endTurn());
    expect(passed).toHaveBeenCalledTimes(1);
  });
});

describe('starting and ending a combat', () => {
  test('a start sends the key and the creatures, and asks for the combat again', async () => {
    const combat = createFakeCombat();
    const { seen } = mount(combat);
    await settle();
    let told: string | null | undefined;
    await act(async () => {
      told = await seen.state?.start({ requestKey: 'k1', tokenIds: ['a', 'b'], surprised: ['b'] });
    });
    expect(told).toBeNull();
    expect(combat.started).toStrictEqual([
      { campaignId: CAMPAIGN, requestKey: 'k1', tokenIds: ['a', 'b'], surprised: ['b'] },
    ]);
    expect(asked(combat)).toHaveLength(2);
  });

  test('an end asks the server and the combat again, and says why when it fails', async () => {
    const combat = createFakeCombat(mine);
    const { seen } = mount(combat);
    await waitFor(() => expect(seen.state?.view).not.toBeNull());
    let told: string | null | undefined;
    await act(async () => {
      told = await seen.state?.end();
    });
    expect(told).toBeNull();
    expect(combat.calls).toContain('end');
    expect(asked(combat)).toHaveLength(2);
    combat.failure = 'forbidden';
    await act(async () => {
      told = await seen.state?.end();
    });
    expect(told).toBe('Solo quien lleva el máster puede hacerlo.');
    expect(asked(combat)).toHaveLength(2);
  });
});

describe('keeping a reaction', () => {
  test('asks the server for the creature and asks for the combat again', async () => {
    const combat = createFakeCombat(mine);
    const { seen } = mount(combat);
    await waitFor(() => expect(seen.state?.view).not.toBeNull());
    await act(async () => seen.state?.holdReaction('t1', true));
    expect(combat.holds).toStrictEqual([{ campaignId: CAMPAIGN, tokenId: 't1', hold: true }]);
    expect(asked(combat)).toHaveLength(2);
    expect(seen.state?.error).toBeNull();
  });

  test('says why in Spanish when the server refuses', async () => {
    const combat = createFakeCombat(mine);
    const { seen } = mount(combat);
    await waitFor(() => expect(seen.state?.view).not.toBeNull());
    combat.failure = 'forbidden';
    await act(async () => seen.state?.holdReaction('t1', false));
    expect(seen.state?.error).toBe('Solo quien lleva el máster puede hacerlo.');
  });
});

describe('acting in the turn', () => {
  const DASH = { kind: 'action', action: 'dash' } as const;
  const DODGE = { kind: 'action', action: 'dodge' } as const;
  const keysOf = (combat: FakeCombat) =>
    combat.acts.map(({ requestKey, tokenId, act }) => [
      requestKey,
      tokenId,
      act.kind === 'action' ? act.action : act.kind,
    ]);

  test('sends the creature and the act with a key, and asks for the combat again', async () => {
    const combat = createFakeCombat(mine);
    combat.acted = { round: 5, position: 3, attack: null, saves: [] };
    const { seen } = mount(combat);
    await waitFor(() => expect(seen.state?.view).not.toBeNull());
    let told: unknown;
    await act(async () => {
      told = await seen.state?.act('t1', DASH);
    });
    expect(told).toStrictEqual({ round: 5, position: 3, attack: null, saves: [] });
    expect(combat.acts).toStrictEqual([
      { campaignId: CAMPAIGN, requestKey: 'key-1', tokenId: 't1', act: DASH },
    ]);
    expect(asked(combat)).toHaveLength(2);
    expect(seen.state).toMatchObject({ busy: false, error: null });
  });

  test('repeats the key when the answer never came, and takes a new one for another act or creature', async () => {
    const combat = createFakeCombat(mine);
    const { seen } = mount(combat);
    await waitFor(() => expect(seen.state?.view).not.toBeNull());
    combat.failure = 'network';
    let told: unknown = 'unset';
    await act(async () => {
      told = await seen.state?.act('t1', DASH);
    });
    expect(told).toBeNull();
    expect(seen.state?.error).toBe('No hay conexión. Inténtalo otra vez.');
    await act(async () => {
      await seen.state?.act('t1', DASH);
    });
    await act(async () => {
      await seen.state?.act('t1', DODGE);
    });
    await act(async () => {
      await seen.state?.act('t2', DODGE);
    });
    combat.failure = null;
    await act(async () => {
      await seen.state?.act('t2', DODGE);
    });
    await act(async () => {
      await seen.state?.act('t2', DODGE);
    });
    expect(keysOf(combat)).toStrictEqual([
      ['key-1', 't1', 'dash'],
      ['key-1', 't1', 'dash'],
      ['key-2', 't1', 'dodge'],
      ['key-3', 't2', 'dodge'],
      ['key-3', 't2', 'dodge'],
      ['key-4', 't2', 'dodge'],
    ]);
    expect(seen.state?.error).toBeNull();
  });

  test.each([
    ['turn_moved', 'El turno ha pasado mientras tanto'],
    ['conflict', 'El combate ha cambiado mientras tanto'],
  ] as const)(
    '%s says so, asks for the combat again and resends nothing by itself',
    async (code, text) => {
      const combat = createFakeCombat(mine);
      const { seen } = mount(combat);
      await waitFor(() => expect(seen.state?.view).not.toBeNull());
      combat.failure = code;
      await act(async () => {
        await seen.state?.act('t1', DASH);
      });
      expect(seen.state?.error).toContain(text);
      expect(asked(combat)).toHaveLength(2);
      expect(combat.acts).toHaveLength(1);
      await act(async () => {
        await seen.state?.act('t1', DASH);
      });
      expect(keysOf(combat)).toStrictEqual([
        ['key-1', 't1', 'dash'],
        ['key-2', 't1', 'dash'],
      ]);
    },
  );

  test('is one at a time', async () => {
    const combat = createFakeCombat(mine);
    const { seen } = mount(combat);
    await waitFor(() => expect(seen.state?.view).not.toBeNull());
    let release = () => {};
    combat.act = (request) =>
      new Promise((resolve) => {
        combat.acts.push(request);
        release = () =>
          resolve({ ok: true, value: { round: 5, position: 3, attack: null, saves: [] } });
      });
    let first: Promise<unknown> | undefined;
    act(() => {
      first = seen.state?.act('t1', DASH);
    });
    await waitFor(() => expect(seen.state?.busy).toBe(true));
    let second: unknown = 'unset';
    await act(async () => {
      second = await seen.state?.act('t1', DODGE);
    });
    expect(second).toBeNull();
    release();
    await act(async () => {
      await first;
    });
    expect(combat.acts).toHaveLength(1);
    expect(seen.state?.busy).toBe(false);
  });
});
