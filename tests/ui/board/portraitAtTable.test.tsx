import { cleanup, screen, waitFor } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { AssetGateway } from '../../../src/application/assets/AssetGateway';
import { openMap } from '../../domain/board/moveFixtures';
import { type Call, recordingContext } from '../maps/fakeContext';
import { renderApp } from '../renderApp';
import { type TableWorld, tableWorld, USER } from './tableWorld';

const A = 'b0000000-0000-4000-8000-00000000000a';
const ALDARA = 'a0000000-0000-4000-8000-0000000000a1';
const ORC = 'a0000000-0000-4000-8000-0000000000f1';
const FACE = 'e0000000-0000-4000-8000-0000000000e1';

let ctx = recordingContext();

class FakeImage {
  onload: (() => void) | null = null;
  set src(_value: string) {
    queueMicrotask(() => this.onload?.());
  }
}

beforeEach(() => {
  localStorage.clear();
  ctx = recordingContext();
  vi.stubGlobal('Image', FakeImage);
  vi.spyOn(HTMLElement.prototype, 'setPointerCapture').mockImplementation(() => {});
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => ctx as never);
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(800);
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(600);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const tokenOf = (world: TableWorld, id: string) => {
  const found = (
    world.fakes.get(A) as NonNullable<ReturnType<TableWorld['fakes']['get']>>
  ).store.board.tokens.find((token) => token.id === id);
  if (!found) throw new Error(id);
  return found;
};

const assetsOf = (): AssetGateway =>
  ({
    signUrls: async (ids: readonly string[]) => ({
      ok: true,
      value: {
        urls: Object.fromEntries(ids.map((id) => [id, `https://files/${id}`])),
        expiresAt: '',
      },
    }),
  }) as unknown as AssetGateway;

async function table(tweak: (world: TableWorld) => void) {
  const world = await tableWorld('gm', [
    { id: A, name: 'La cripta', map: { ...openMap(8, 8), fog: false } },
  ]);
  tweak(world);
  renderApp(`/bedian/campanas/${world.campaignId}/mesa`, {
    auth: world.auth,
    campaigns: world.campaignStore.as(USER),
    board: world.gateway,
    seats: world.seats,
    assets: assetsOf(),
  });
  await screen.findByRole('application');
  await waitFor(() => expect(document.querySelector('.piece-overlay')).toBeTruthy());
  return world;
}

const faces = () =>
  ctx.calls.filter((call: Call) => call.name === 'drawImage' && call.args[0] instanceof FakeImage);
const initials = () =>
  ctx.calls.filter((call: Call) => call.name === 'fillText').map((call) => call.args[0]);

describe('what a token wears at the table', () => {
  test('a portrait in place of the initial once it has loaded, for the token of its character only', async () => {
    await table((world) => {
      Object.assign(tokenOf(world, ALDARA), { portraitAssetId: FACE });
    });
    await waitFor(() => expect(faces()).toHaveLength(1));
    expect(initials()).not.toContain('A');
    expect(initials()).toContain('O');
  });

  test('the initial while there is no portrait', async () => {
    await table(() => {});
    await waitFor(() => expect(initials()).toContain('A'));
    expect(faces()).toHaveLength(0);
  });

  test('a ring of the border colour the token carries, and of its side without one', async () => {
    await table((world) => {
      Object.assign(tokenOf(world, ORC), { borderColor: '#12ab9f' });
    });
    const rings = () =>
      ctx.calls
        .filter((call) => call.name === 'stroke' && call.lineWidth === 3)
        .map((call) => call.strokeStyle);
    await waitFor(() => expect(rings()).toContain('#12ab9f'));
    expect(rings().filter((style) => style === '#12ab9f')).toHaveLength(1);
    expect(rings().length).toBeGreaterThan(1);
  });
});
