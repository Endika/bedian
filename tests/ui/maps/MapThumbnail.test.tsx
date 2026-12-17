import { act, cleanup, render, screen } from '@testing-library/preact';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { blankMap } from '../../../src/application/board/editor/blankMap';
import type { MapRepository } from '../../../src/application/board/MapRepository';
import type { Services } from '../../../src/application/services';
import { MapThumbnail, THUMBNAIL_BOX } from '../../../src/ui/maps/MapThumbnail';
import { ServicesProvider } from '../../../src/ui/services/ServicesProvider';
import { createFakeMapStore } from '../../fakes/fakeMaps';
import { recordingContext } from './fakeContext';
import { watchObservers } from './fakeObserver';

const ID = '00000000-0000-4000-8000-0000000000a1';

let ctx: ReturnType<typeof recordingContext>;

beforeEach(() => {
  ctx = recordingContext();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as never);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.stubGlobal('devicePixelRatio', 1);
});

async function show(maps: MapRepository) {
  render(
    <ServicesProvider services={{ maps } as unknown as Services}>
      <MapThumbnail mapId={ID} name="Cripta" />
    </ServicesProvider>,
  );
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

async function stored(width = 20, height = 15) {
  const maps = createFakeMapStore().as('ana');
  await maps.create({ id: ID, name: 'Cripta', map: blankMap(width, height) });
  return maps;
}

const canvas = () => screen.getByRole('img', { name: 'Vista previa del mapa Cripta' });

test('draws the whole map inside the box, with no frame of a screen on it', async () => {
  await show(await stored());
  const element = canvas() as HTMLCanvasElement;
  expect(THUMBNAIL_BOX).toStrictEqual({ width: 160, height: 112 });
  const scale = Math.min(160 / 20, 112 / 15);
  expect(parseFloat(element.style.width)).toBeCloseTo(20 * scale, 3);
  expect(element.width).toBe(Math.round(20 * scale));
  expect(element.height).toBe(Math.round(15 * scale));
  expect(ctx.calls.find((call) => call.name === 'fillRect')?.args).toStrictEqual([
    0,
    0,
    20 * scale,
    15 * scale,
  ]);
  expect(ctx.calls.filter((call) => call.name === 'strokeRect')).toHaveLength(0);
});

test('a tall map is fitted by its height', async () => {
  await show(await stored(10, 30));
  const scale = 112 / 30;
  expect(parseFloat((canvas() as HTMLCanvasElement).style.width)).toBeCloseTo(10 * scale, 3);
});

test.each([
  [2, 2],
  [0, 1],
  [0.5, 1],
  [5, 3],
])('with a screen ratio of %s the canvas is drawn at %s', async (given, used) => {
  vi.stubGlobal('devicePixelRatio', given);
  await show(await stored());
  const element = canvas() as HTMLCanvasElement;
  expect(ctx.calls.find((call) => call.name === 'scale')?.args).toStrictEqual([used, used]);
  expect(element.width).toBe(Math.round(20 * (112 / 15) * used));
});

test('draws again when the theme changes', async () => {
  await show(await stored());
  const before = ctx.calls.filter((call) => call.name === 'clearRect').length;
  await act(async () => {
    document.documentElement.setAttribute('data-theme', 'light');
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  document.documentElement.removeAttribute('data-theme');
  expect(ctx.calls.filter((call) => call.name === 'clearRect').length).toBeGreaterThan(before);
});

test('says it is opening the map while it is read', async () => {
  const maps = { get: () => new Promise(() => {}) } as unknown as MapRepository;
  await show(maps);
  expect(screen.getByText('Abriendo el mapa…')).toBeTruthy();
  expect(screen.queryByRole('img')).toBeNull();
});

test.each([
  ['a map that is not there', async () => ({ ok: true, value: null })],
  ['a map that cannot be read', async () => ({ ok: false, error: 'invalid' })],
  ['a read that fails', () => Promise.reject(new Error('boom'))],
])('says there is no picture for %s', async (_name, get) => {
  await show({ get } as unknown as MapRepository);
  expect(screen.getByText('Sin vista previa')).toBeTruthy();
  expect(screen.queryByRole('img')).toBeNull();
});

test('a browser with no canvas draws nothing and does not fail', async () => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  await show(await stored());
  expect(canvas()).toBeTruthy();
  expect(ctx.calls).toStrictEqual([]);
});

test('with no IntersectionObserver the picture is read at once', async () => {
  await show(await stored());
  expect(canvas()).toBeTruthy();
  expect(document.querySelector('.map-thumb-pending')).toBeNull();
});

test('waits for the map to be near the screen before reading it', async () => {
  const observers = watchObservers();
  const reads: string[] = [];
  const inner = await stored();
  await show({
    ...inner,
    get: (id: string) => {
      reads.push(id);
      return inner.get(id);
    },
  } as MapRepository);
  expect(reads).toStrictEqual([]);
  expect(document.querySelector('.map-thumb-pending')).not.toBeNull();
  expect(observers[0]?.options).toStrictEqual({ rootMargin: '300px' });
  await act(async () => observers[0]?.report(false));
  expect(reads).toStrictEqual([]);
  await act(async () => observers[0]?.report(true));
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  expect(reads).toStrictEqual([ID]);
  expect(canvas()).toBeTruthy();
  expect(document.querySelector('.map-thumb-pending')).toBeNull();
  expect(observers[0]?.disconnected).toBe(true);
});
