import { act, cleanup, render } from '@testing-library/preact';
import { afterEach, expect, test } from 'vitest';
import type {
  MapListing,
  MapRepository,
  MapStoreResult,
  MapSummary,
} from '../../../../src/application/board/MapRepository';
import { mapErrorMessage } from '../../../../src/application/board/messages';
import type { Services } from '../../../../src/application/services';
import { useMapShelf } from '../../../../src/ui/campaign/dossier/useMapShelf';
import { ServicesProvider } from '../../../../src/ui/services/ServicesProvider';

afterEach(cleanup);

const summary = (name: string): MapSummary => ({
  id: `id-${name}`,
  name,
  width: 5,
  height: 5,
  updatedAt: '2026-12-16T10:00:00.000Z',
});

const listing = (...names: string[]): MapStoreResult<MapListing> => ({
  ok: true,
  value: { maps: names.map(summary), unreadableIds: [] },
});

type Reader = {
  resolve(result: MapStoreResult<MapListing>): void;
  reject(): void;
};

function setup() {
  const readers: Reader[] = [];
  const maps = {
    list: () =>
      new Promise<MapStoreResult<MapListing>>((resolve, reject) =>
        readers.push({ resolve, reject: () => reject(new Error('boom')) }),
      ),
  } as unknown as MapRepository;
  const hook: { current: ReturnType<typeof useMapShelf> | null } = { current: null };
  function Probe() {
    hook.current = useMapShelf();
    return null;
  }
  render(
    <ServicesProvider services={{ maps } as unknown as Services}>
      <Probe />
    </ServicesProvider>,
  );
  return { readers, shelf: () => hook.current as NonNullable<typeof hook.current> };
}

const flush = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));

test('is loading until the library answers, and then holds its maps', async () => {
  const { readers, shelf } = setup();
  expect(shelf().shelf).toStrictEqual({ status: 'loading' });
  readers[0]?.resolve(listing('A', 'B'));
  await flush();
  expect(shelf().shelf).toStrictEqual({ status: 'ready', maps: [summary('A'), summary('B')] });
});

test('says why the library could not be read, and reads it again on request', async () => {
  const { readers, shelf } = setup();
  readers[0]?.resolve({ ok: false, error: 'network' });
  await flush();
  expect(shelf().shelf).toStrictEqual({ status: 'failed', message: mapErrorMessage('network') });
  await act(async () => shelf().retry());
  expect(shelf().shelf).toStrictEqual({ status: 'loading' });
  readers[1]?.resolve(listing('A'));
  await flush();
  expect(shelf().shelf.status).toBe('ready');
});

test('a read that throws is an unknown failure', async () => {
  const { readers, shelf } = setup();
  readers[0]?.reject();
  await flush();
  expect(shelf().shelf).toStrictEqual({ status: 'failed', message: mapErrorMessage('unknown') });
});

test('a map added shows at once, and the answer of the new read replaces it', async () => {
  const { readers, shelf } = setup();
  readers[0]?.resolve(listing('A'));
  await flush();
  await act(async () => shelf().added(summary('B')));
  expect(shelf().shelf).toStrictEqual({ status: 'ready', maps: [summary('A'), summary('B')] });
  readers[1]?.resolve(listing('A', 'B', 'C'));
  await flush();
  expect(shelf().shelf).toStrictEqual({
    status: 'ready',
    maps: [summary('A'), summary('B'), summary('C')],
  });
});

test('an answer that comes after a newer read was asked for is dropped', async () => {
  const { readers, shelf } = setup();
  readers[0]?.resolve(listing('A'));
  await flush();
  await act(async () => shelf().added(summary('B')));
  await act(async () => shelf().added(summary('C')));
  readers[1]?.resolve(listing('A'));
  await flush();
  expect(shelf().shelf).toStrictEqual({
    status: 'ready',
    maps: [summary('A'), summary('B'), summary('C')],
  });
  readers[2]?.resolve(listing('A', 'B', 'C'));
  await flush();
  expect(shelf().shelf).toMatchObject({ status: 'ready', maps: [{}, {}, {}] });
});

test('a failure that comes late is dropped too', async () => {
  const { readers, shelf } = setup();
  await act(async () => shelf().added(summary('B')));
  readers[0]?.reject();
  readers[1]?.resolve(listing('B'));
  await flush();
  expect(shelf().shelf).toStrictEqual({ status: 'ready', maps: [summary('B')] });
});

test('a map added before the first answer waits for it', async () => {
  const { readers, shelf } = setup();
  await act(async () => shelf().added(summary('B')));
  expect(shelf().shelf).toStrictEqual({ status: 'loading' });
  readers[1]?.resolve(listing('B'));
  await flush();
  expect(shelf().shelf).toStrictEqual({ status: 'ready', maps: [summary('B')] });
});

test('an answer after the screen is gone is dropped', async () => {
  const { readers } = setup();
  cleanup();
  readers[0]?.resolve(listing('A'));
  readers[0]?.reject();
  await flush();
});
