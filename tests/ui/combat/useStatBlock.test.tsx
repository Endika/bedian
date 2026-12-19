import { act, cleanup, render, waitFor } from '@testing-library/preact';
import { afterEach, describe, expect, test } from 'vitest';
import type { Services } from '../../../src/application/services';
import { useStatBlock } from '../../../src/ui/combat/useStatBlock';
import { ServicesProvider } from '../../../src/ui/services/ServicesProvider';
import { goblin } from '../../fakes/compendiumData';
import { createFakeProfiles } from '../../fakes/fakeProfiles';

afterEach(cleanup);

type Source = { monster(id: string): Promise<unknown> };

function mount(compendium: Source, profiles: unknown = createFakeProfiles()) {
  const seen: { read: ReturnType<typeof useStatBlock> | null } = { read: null };
  function Probe({ id }: { id: string | null }) {
    seen.read = useStatBlock(id);
    return null;
  }
  const tree = (id: string | null) => (
    <ServicesProvider services={{ compendium, profiles } as unknown as Services}>
      <Probe id={id} />
    </ServicesProvider>
  );
  const view = render(tree('goblin'));
  return { seen, show: (id: string | null) => view.rerender(tree(id)) };
}

const book: Source = { monster: async (id) => (id === 'goblin' ? goblin : null) };

describe('the stat block of a creature', () => {
  test('is read with the abilities and damage types of the profile, and is loading until then', async () => {
    const { seen } = mount(book);
    expect(seen.read).toStrictEqual({
      state: 'loading',
      monster: null,
      abilities: [],
      damageTypes: [],
    });
    await waitFor(() => expect(seen.read?.state).toBe('ready'));
    expect(seen.read?.monster).toBe(goblin);
    expect(seen.read?.abilities.map(({ id }) => id)).toContain('dex');
    expect(seen.read?.damageTypes.map(({ id }) => id)).toContain('fire');
  });

  test('is none for a creature that is no monster of the book', async () => {
    const { seen, show } = mount(book);
    await waitFor(() => expect(seen.read?.state).toBe('ready'));
    show(null);
    expect(seen.read?.state).toBe('loading');
    await waitFor(() => expect(seen.read?.state).toBe('none'));
    expect(seen.read?.monster).toBeNull();
  });

  test('failed is what a monster the book does not have, or a source that fails, comes to', async () => {
    const missing = mount(book);
    missing.show('dragon');
    await waitFor(() => expect(missing.seen.read?.state).toBe('failed'));
    cleanup();
    const broken = mount({
      monster: async () => {
        throw new Error('offline');
      },
    });
    await waitFor(() => expect(broken.seen.read?.state).toBe('failed'));
    expect(broken.seen.read).toMatchObject({ monster: null, abilities: [], damageTypes: [] });
  });

  test.each(['answer', 'failure'])(
    'says nothing of a creature the person has left: %s',
    async (how) => {
      const noop = () => {};
      let settle: () => void = noop;
      const slow: Source = {
        monster: () =>
          new Promise((resolve, reject) => {
            settle = () => (how === 'answer' ? resolve(goblin) : reject(new Error('offline')));
          }),
      };
      const { seen, show } = mount(slow);
      await waitFor(() => expect(settle).not.toBe(noop));
      show('other');
      await act(async () => {
        settle();
      });
      expect(seen.read?.state).toBe('loading');
    },
  );
});
