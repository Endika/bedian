import { act, cleanup, render } from '@testing-library/preact';
import { afterEach, expect, test } from 'vitest';
import type {
  MapOutline,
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

const outline = (total: number, ...names: string[]): MapStoreResult<MapOutline> => ({
  ok: true,
  value: { maps: names.map(summary), total },
});

type Reader = {
  resolve(result: MapStoreResult<MapOutline>): void;
  reject(): void;
};

function setup() {
  const readers: Reader[] = [];
  const maps = {
    outline: () =>
      new Promise<MapStoreResult<MapOutline>>((resolve, reject) =>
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

test('is loading until the library answers, and then holds its maps and how many there are', async () => {
  const { readers, shelf } = setup();
  expect(shelf().shelf).toStrictEqual({ status: 'loading' });
  readers[0]?.resolve(outline(3, 'A', 'B'));
  await flush();
  expect(shelf().shelf).toStrictEqual({
    status: 'ready',
    maps: [summary('A'), summary('B')],
    total: 3,
  });
});

test('says why the library could not be read, and reads it again on request', async () => {
  const { readers, shelf } = setup();
  readers[0]?.resolve({ ok: false, error: 'network' });
  await flush();
  expect(shelf().shelf).toStrictEqual({ status: 'failed', message: mapErrorMessage('network') });
  await act(async () => shelf().retry());
  expect(shelf().shelf).toStrictEqual({ status: 'loading' });
  readers[1]?.resolve(outline(1, 'A'));
  await flush();
  expect(shelf().shelf.status).toBe('ready');
});

test('a read that throws is an unknown failure', async () => {
  const { readers, shelf } = setup();
  readers[0]?.reject();
  await flush();
  expect(shelf().shelf).toStrictEqual({ status: 'failed', message: mapErrorMessage('unknown') });
});

test('a map added shows at once and counts, and the library is not read again', async () => {
  const { readers, shelf } = setup();
  readers[0]?.resolve(outline(1, 'A'));
  await flush();
  await act(async () => shelf().added(summary('B')));
  expect(shelf().shelf).toStrictEqual({
    status: 'ready',
    maps: [summary('A'), summary('B')],
    total: 2,
  });
  await flush();
  expect(readers).toHaveLength(1);
});

test('a map added before the library has answered is not on the shelf yet', async () => {
  const { readers, shelf } = setup();
  await act(async () => shelf().added(summary('B')));
  expect(shelf().shelf).toStrictEqual({ status: 'loading' });
  readers[0]?.resolve(outline(1, 'B'));
  await flush();
  expect(shelf().shelf).toStrictEqual({ status: 'ready', maps: [summary('B')], total: 1 });
});

test('a map removed before the library has answered changes nothing until it answers', async () => {
  const { readers, shelf } = setup();
  await act(async () => shelf().removed('map-A'));
  expect(shelf().shelf).toStrictEqual({ status: 'loading' });
  readers[0]?.resolve(outline(1, 'A'));
  await flush();
  expect(shelf().shelf).toStrictEqual({ status: 'ready', maps: [summary('A')], total: 1 });
});

test('an answer that comes after the screen is gone is dropped', async () => {
  const { readers } = setup();
  cleanup();
  readers[0]?.resolve(outline(1, 'A'));
  readers[0]?.reject();
  await flush();
});

test('a read that fails after the screen is gone is dropped too', async () => {
  const { readers } = setup();
  cleanup();
  readers[0]?.reject();
  await flush();
});

test('an answer to a read that was replaced by a retry is dropped', async () => {
  const { readers, shelf } = setup();
  readers[0]?.resolve({ ok: false, error: 'network' });
  await flush();
  await act(async () => shelf().retry());
  await act(async () => shelf().retry());
  readers[1]?.resolve(outline(9, 'old'));
  readers[2]?.resolve(outline(1, 'A'));
  await flush();
  expect(shelf().shelf).toStrictEqual({ status: 'ready', maps: [summary('A')], total: 1 });
});

test('a failure of a read that was replaced by a retry is dropped', async () => {
  const { readers, shelf } = setup();
  readers[0]?.resolve({ ok: false, error: 'network' });
  await flush();
  await act(async () => shelf().retry());
  await act(async () => shelf().retry());
  readers[1]?.reject();
  readers[2]?.resolve(outline(1, 'A'));
  await flush();
  expect(shelf().shelf).toStrictEqual({ status: 'ready', maps: [summary('A')], total: 1 });
});
