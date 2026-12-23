import { cleanup, render, waitFor } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { AssetGateway } from '../../../src/application/assets/AssetGateway';
import type { Services } from '../../../src/application/services';
import { createContentIllustrations } from '../../../src/infrastructure/assets/contentIllustrations';
import { usePortraits } from '../../../src/ui/board/usePortraits';
import { ServicesProvider } from '../../../src/ui/services/ServicesProvider';

const A = 'b0000000-0000-4000-8000-0000000000a1';
const B = 'b0000000-0000-4000-8000-0000000000b2';

const illustrations = createContentIllustrations();

let created: FakeImage[] = [];
let failLoads = false;

class FakeImage {
  onload: (() => void) | null = null;
  constructor() {
    created.push(this);
  }
  set src(value: string) {
    this.address = value;
    if (!failLoads) queueMicrotask(() => this.onload?.());
  }
  address = '';
}

beforeEach(() => {
  created = [];
  failLoads = false;
  vi.stubGlobal('Image', FakeImage);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

type Reply = Awaited<ReturnType<AssetGateway['signUrls']>>;

const gateway = (answer: (ids: readonly string[]) => Reply) => {
  const asked: (readonly string[])[] = [];
  const assets = {
    signUrls: async (ids: readonly string[]) => {
      asked.push(ids);
      return answer(ids);
    },
  } as unknown as AssetGateway;
  return { assets, asked };
};

const signing = (ids: readonly string[]): Reply => ({
  ok: true,
  value: { urls: Object.fromEntries(ids.map((id) => [id, `https://files/${id}`])), expiresAt: '' },
});

function Probe({ ids, seen }: { ids: readonly (string | null)[]; seen: (keys: string[]) => void }) {
  seen([...usePortraits(ids).keys()]);
  return null;
}

function mount(assets: AssetGateway, ids: readonly (string | null)[]) {
  const seen = vi.fn<(keys: string[]) => void>();
  const tree = (list: readonly (string | null)[]) => (
    <ServicesProvider services={{ assets, illustrations } as unknown as Services}>
      <Probe ids={list} seen={seen} />
    </ServicesProvider>
  );
  const view = render(tree(ids));
  return { seen, again: (list: readonly (string | null)[]) => view.rerender(tree(list)), view };
}

describe('the portraits of a board', () => {
  test('are asked for once each, whatever the order and the repeats, and none for a token without one', async () => {
    const { assets, asked } = gateway(signing);
    const { seen } = mount(assets, [B, null, A, B]);
    await waitFor(() => expect(seen).toHaveBeenLastCalledWith([A, B]));
    expect(asked).toStrictEqual([[A, B]]);
    expect(created.map((image) => image.address).sort()).toStrictEqual([
      `https://files/${A}`,
      `https://files/${B}`,
    ]);
  });

  test('of the stock kind are loaded from the files of the app without being signed', async () => {
    const { assets, asked } = gateway(signing);
    const { seen } = mount(assets, ['stock:elfo-f-magico', A]);
    await waitFor(() => expect(seen).toHaveBeenLastCalledWith(['stock:elfo-f-magico', A]));
    expect(asked).toStrictEqual([[A]]);
    expect(created.map((image) => image.address)).toContain('/bedian/portraits/elfo-f-magico.webp');
  });

  test('ask for nothing when no token has one', async () => {
    const { assets, asked } = gateway(signing);
    const { seen } = mount(assets, [null, null]);
    await Promise.resolve();
    expect(asked).toStrictEqual([]);
    expect(seen).toHaveBeenLastCalledWith([]);
  });

  test('are asked for again only for the files that are new', async () => {
    const { assets, asked } = gateway(signing);
    const { seen, again } = mount(assets, [A]);
    await waitFor(() => expect(seen).toHaveBeenLastCalledWith([A]));
    again([A, B]);
    await waitFor(() => expect(seen).toHaveBeenLastCalledWith([A, B]));
    again([B, A]);
    await Promise.resolve();
    expect(asked).toStrictEqual([[A], [B]]);
  });

  test('are not shown when the server gives no address, or the picture does not load', async () => {
    const refusing = gateway(() => ({ ok: false, error: 'network' }));
    const refused = mount(refusing.assets, [A]);
    await waitFor(() => expect(refusing.asked).toHaveLength(1));
    expect(refused.seen).toHaveBeenLastCalledWith([]);
    cleanup();

    failLoads = true;
    const answering = gateway(signing);
    const broken = mount(answering.assets, [A]);
    await waitFor(() => expect(created).toHaveLength(1));
    expect(broken.seen).toHaveBeenLastCalledWith([]);
  });
});
