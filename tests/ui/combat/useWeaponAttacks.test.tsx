import { act, cleanup, render, waitFor } from '@testing-library/preact';
import { afterEach, describe, expect, test } from 'vitest';
import type { Services } from '../../../src/application/services';
import { useWeaponAttacks } from '../../../src/ui/combat/useWeaponAttacks';
import { ServicesProvider } from '../../../src/ui/services/ServicesProvider';
import { fighterCharacter } from '../../domain/character/creationFixtures';
import { createFakeProfiles } from '../../fakes/fakeProfiles';

afterEach(cleanup);

const SHEET = 'd0000000-0000-4000-8000-0000000000c1';

type Repository = {
  get(id: string): Promise<unknown>;
  getInParty(id: string): Promise<unknown>;
};

function mount(characters: Partial<Repository>, profiles = createFakeProfiles()) {
  const seen: { read: ReturnType<typeof useWeaponAttacks> | null } = { read: null };
  function Probe({ id, own, turn }: { id: string | null; own: boolean; turn: string }) {
    seen.read = useWeaponAttacks(id, own, turn);
    return null;
  }
  const tree = (id: string | null, own: boolean, turn: string) => (
    <ServicesProvider services={{ characters, profiles } as unknown as Services}>
      <Probe id={id} own={own} turn={turn} />
    </ServicesProvider>
  );
  const view = render(tree(SHEET, true, '1:1'));
  return {
    seen,
    view,
    show: (id: string | null, own = true, turn = '1:1') => view.rerender(tree(id, own, turn)),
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

  test.each(['answer', 'failure'])(
    'forget what comes after the person has left: %s',
    async (how) => {
      let settle: () => void = () => {};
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
