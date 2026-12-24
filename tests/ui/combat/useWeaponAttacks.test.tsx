import { act, cleanup, render, waitFor } from '@testing-library/preact';
import { afterEach, describe, expect, test } from 'vitest';
import type { Services } from '../../../src/application/services';
import { DEFAULT_TABLE_SETTINGS } from '../../../src/domain/campaign/tableSettings';
import { homebrewContent } from '../../../src/domain/mechanics/homebrewAtTable';
import { useWeaponAttacks } from '../../../src/ui/combat/useWeaponAttacks';
import { ServicesProvider } from '../../../src/ui/services/ServicesProvider';
import { fighterCharacter } from '../../domain/character/creationFixtures';
import { homebrew } from '../../domain/character/homebrewFixtures';
import { createFakeHomebrew } from '../../fakes/fakeHomebrew';
import { createFakeProfiles } from '../../fakes/fakeProfiles';
import { createFakeTableEvents } from '../../fakes/fakeTableEvents';

afterEach(cleanup);

const SHEET = 'd0000000-0000-4000-8000-0000000000c1';

type Repository = {
  get(id: string): Promise<unknown>;
  getInParty(id: string): Promise<unknown>;
};

function mount(
  characters: Partial<Repository>,
  profiles = createFakeProfiles(),
  homebrewRulings = createFakeHomebrew(),
) {
  const campaigns = {
    getSettings: async () => ({ ok: true, value: { ...DEFAULT_TABLE_SETTINGS, gmMode: 'humano' } }),
  };
  const tableEvents = createFakeTableEvents();
  const seen: { read: ReturnType<typeof useWeaponAttacks> | null } = { read: null };
  type Asked = { id: string | null; own: boolean; turn: string; saved: string | null };
  function Probe({ id, own, turn, saved }: Asked) {
    seen.read = useWeaponAttacks('t1', id, own, turn, saved);
    return null;
  }
  const tree = (id: string | null, own: boolean, turn: string, saved: string | null = null) => (
    <ServicesProvider
      services={
        {
          characters,
          profiles,
          campaigns,
          homebrew: homebrewRulings,
          tableEvents,
        } as unknown as Services
      }
    >
      <Probe id={id} own={own} turn={turn} saved={saved} />
    </ServicesProvider>
  );
  const view = render(tree(SHEET, true, '1:1'));
  return {
    seen,
    tableEvents,
    view,
    show: (id: string | null, own = true, turn = '1:1', saved: string | null = null) =>
      view.rerender(tree(id, own, turn, saved)),
  };
}

const stored = {
  ok: true,
  value: { character: fighterCharacter({ id: SHEET }), profileId: 'srd-5.2', updatedAt: 't' },
};
const ready = (calls: string[]) => ({
  get: async (id: string) => {
    calls.push(`get:${id}`);
    return stored;
  },
  getInParty: async (id: string) => {
    calls.push(`party:${id}`);
    return stored;
  },
});

describe('the attacks of a sheet', () => {
  test('are read as own or as one of the party, and are those of the sheet', async () => {
    const calls: string[] = [];
    const { seen, show } = mount(ready(calls));
    expect(seen.read).toStrictEqual({ sheet: 'loading', choices: [] });
    await waitFor(() => expect(seen.read?.sheet).toBe('ready'));
    expect(seen.read?.choices.map(({ name }) => name)).toStrictEqual(['Ataque sin armas']);
    show(SHEET, false, '1:2');
    await waitFor(() => expect(calls).toStrictEqual([`get:${SHEET}`, `party:${SHEET}`]));
  });

  test('are read again when a sheet is saved, and when the table is told something', async () => {
    const calls: string[] = [];
    const { seen, show, tableEvents } = mount(ready(calls));
    await waitFor(() => expect(seen.read?.sheet).toBe('ready'));
    show(SHEET, true, '1:1', '2026-12-24T10:00:00Z');
    await waitFor(() => expect(calls).toHaveLength(2));
    act(() => tableEvents.emit('t1', { kind: 'turn' }));
    act(() => tableEvents.emit('t1', { kind: 'events' }));
    await waitFor(() => expect(calls).toHaveLength(3));
    act(() => tableEvents.emit('t1', { kind: 'events' }));
    await waitFor(() => expect(calls).toHaveLength(4));
  });

  describe('with a homebrew weapon that the rules do not allow', () => {
    const strong = homebrew({ effects: [{ kind: 'attack', bonus: 9 }] });
    const character = fighterCharacter({ id: SHEET, homebrew: [strong] });
    const get = async () => ({ ok: true, value: { ...stored.value, character } });
    const bonusOf = async (rulings: ReturnType<typeof createFakeHomebrew>) => {
      const { seen } = mount({ get }, undefined, rulings);
      await waitFor(() => expect(seen.read?.sheet).not.toBe('loading'));
      const label = seen.read?.choices.find(({ name }) => name === strong.name)?.label;
      return label && Number(label.match(/\+(\d+),/)?.[1]);
    };

    test('are those the table decided', async () => {
      const waiting = await bonusOf(createFakeHomebrew());
      cleanup();
      const accepted = await bonusOf(
        createFakeHomebrew([
          {
            characterId: SHEET,
            itemId: strong.id,
            content: homebrewContent(strong),
            verdict: 'accepted',
          },
        ]),
      );
      expect(accepted).toBe((waiting as number) + 9);
    });

    test('are told to have failed when the decisions cannot be read', async () => {
      const rulings = createFakeHomebrew();
      rulings.fail('network');
      expect(await bonusOf(rulings)).toBeUndefined();
    });
  });

  test('are none to read for a creature without a sheet', async () => {
    const calls: string[] = [];
    const { seen, show } = mount(ready(calls));
    show(null);
    await act(async () => {});
    expect(seen.read).toStrictEqual({ sheet: 'loading', choices: [] });
  });

  test('are loading again for another character, never those of the one before', async () => {
    const { seen, show } = mount(ready([]));
    await waitFor(() => expect(seen.read?.sheet).toBe('ready'));
    show('another');
    expect(seen.read).toStrictEqual({ sheet: 'loading', choices: [] });
  });

  test.each([
    ['a character that is not there', async () => ({ ok: true, value: null })],
    ['a store that fails', async () => ({ ok: false, error: 'network' })],
    [
      'a store that throws',
      async () => {
        throw new Error('offline');
      },
    ],
  ])('are told to have failed for %s', async (_name, get) => {
    const { seen } = mount({ get });
    await waitFor(() => expect(seen.read?.sheet).toBe('failed'));
  });

  test('are told to have failed when the profile cannot be read, and nothing is told once the person has left', async () => {
    const profiles = createFakeProfiles();
    const load = async () => {
      throw new Error('offline');
    };
    const first = mount(ready([]), { ...profiles, load } as never);
    await waitFor(() => expect(first.seen.read?.sheet).toBe('failed'));
    cleanup();
    let reject: () => void = () => {};
    const slow = () =>
      new Promise<never>((_, no) => {
        reject = () => no(new Error('offline'));
      });
    const second = mount(ready([]), { ...profiles, load: slow } as never);
    second.show(null);
    await act(async () => {
      reject();
    });
    expect(second.seen.read?.sheet).toBe('loading');
  });

  test.each(['answer', 'failure'])(
    'forget what comes after the person has left: %s',
    async (how) => {
      const noop = () => {};
      let settle: () => void = noop;
      const get = () =>
        new Promise((resolve, reject) => {
          settle = () => (how === 'answer' ? resolve(stored) : reject(new Error('offline')));
        });
      const { seen, show } = mount({ get });
      await act(async () => {});
      show(null);
      await act(async () => {
        settle();
      });
      expect(seen.read?.sheet).toBe('loading');
    },
  );
});
