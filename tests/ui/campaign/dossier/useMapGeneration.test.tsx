import { act, cleanup, render } from '@testing-library/preact';
import { afterEach, expect, test, vi } from 'vitest';
import {
  MAP_LIMIT,
  type MapRepository,
  type MapSummary,
} from '../../../../src/application/board/MapRepository';
import { mapErrorMessage } from '../../../../src/application/board/messages';
import type {
  CampaignWriter,
  GeneratedMap,
  WriterResult,
} from '../../../../src/application/campaign/dossier/CampaignWriter';
import { mapWriterErrorMessage } from '../../../../src/application/campaign/dossier/writerMessages';
import type { Services } from '../../../../src/application/services';
import {
  CANCELLED_MESSAGE,
  useMapGeneration,
} from '../../../../src/ui/campaign/dossier/useMapGeneration';
import { ServicesProvider } from '../../../../src/ui/services/ServicesProvider';
import { mapOf } from '../../../application/board/generated/generatedMapFixtures';
import { createFakeMapStore } from '../../../fakes/fakeMaps';

afterEach(cleanup);

type Hook = ReturnType<typeof useMapGeneration>;

function setup(maps: MapRepository, writer: CampaignWriter) {
  const made: [string, MapSummary][] = [];
  const hook: { current: Hook | null } = { current: null };
  function Probe() {
    hook.current = useMapGeneration('campaign', (placeId, map) => made.push([placeId, map]));
    return null;
  }
  render(
    <ServicesProvider services={{ writer, maps } as unknown as Services}>
      <Probe />
    </ServicesProvider>,
  );
  const ctl = () => hook.current as Hook;
  return { made, ctl };
}

const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));

function manualWriter() {
  const pending: ((result: WriterResult<GeneratedMap>) => void)[] = [];
  const requests: unknown[] = [];
  const writer = {
    draftMap: (request: unknown) => {
      requests.push(request);
      return new Promise<WriterResult<GeneratedMap>>((resolve) => pending.push(resolve));
    },
  } as unknown as CampaignWriter;
  return { writer, pending, requests };
}

test('asks the writer once while a map is still being drawn', async () => {
  const { writer, requests } = manualWriter();
  const { ctl } = setup(createFakeMapStore().as('ana'), writer);
  await act(async () => {
    void ctl().ask('place', 'El pozo');
    void ctl().ask('other', 'La torre');
  });
  await settle();
  await act(async () => {
    void ctl().ask('other', 'La torre');
  });
  expect(requests).toStrictEqual([{ campaignId: 'campaign', request: 'El pozo' }]);
  expect(ctl().working).toBe('place');
});

test('keeps the map in the library and says which one it is', async () => {
  const { writer, pending } = manualWriter();
  const store = createFakeMapStore();
  const maps = store.as('ana');
  const { ctl, made } = setup(maps, writer);
  await act(async () => {
    void ctl().ask('place', 'El pozo');
  });
  await settle();
  await act(async () => {
    pending[0]?.({ ok: true, value: mapOf() });
  });
  await settle();
  const listed = await maps.list();
  if (!listed.ok) throw new Error('no list');
  expect(listed.value.maps).toHaveLength(1);
  const [stored] = listed.value.maps;
  expect(made).toStrictEqual([['place', stored]]);
  expect(stored?.name).toBe('Cripta del pantano');
  expect(ctl().working).toBeNull();
  expect(ctl().notice).toBeNull();
});

test('tells why the writer failed, and frees the place', async () => {
  const { writer, pending } = manualWriter();
  const { ctl, made } = setup(createFakeMapStore().as('ana'), writer);
  await act(async () => {
    void ctl().ask('place', 'El pozo');
  });
  await settle();
  await act(async () => {
    pending[0]?.({ ok: false, error: 'timeout' });
  });
  await settle();
  expect(ctl().notice).toStrictEqual({
    kind: 'failed',
    text: mapWriterErrorMessage({ ok: false, error: 'timeout' }),
  });
  expect(ctl().working).toBeNull();
  expect(made).toStrictEqual([]);
});

test('a full library is told before the writer is asked, and nothing is paid for', async () => {
  const { writer, requests } = manualWriter();
  const store = createFakeMapStore().as('ana');
  const full = {
    ...store,
    list: async () => ({
      ok: true,
      value: {
        maps: Array.from({ length: MAP_LIMIT }, (_, n) => ({
          id: String(n),
          name: 'Mapa',
          width: 5,
          height: 5,
          updatedAt: '2026-12-16T10:00:00.000Z',
        })),
        unreadableIds: [],
      },
    }),
  };
  const { ctl } = setup(full as unknown as MapRepository, writer);
  await act(async () => {
    void ctl().ask('place', 'El pozo');
  });
  await settle();
  expect(requests).toStrictEqual([]);
  expect(ctl().notice).toStrictEqual({ kind: 'failed', text: mapErrorMessage('too_many') });
  expect(ctl().working).toBeNull();
});

test('a library that cannot be read is told too, and the writer is not asked', async () => {
  const { writer, requests } = manualWriter();
  const { ctl } = setup(createFakeMapStore({ failWith: 'network' }).as('ana'), writer);
  await act(async () => {
    void ctl().ask('place', 'El pozo');
  });
  await settle();
  expect(requests).toStrictEqual([]);
  expect(ctl().notice?.text).toBe(mapErrorMessage('network'));
});

test('a map that the library refuses after it was drawn is told, and linked to nothing', async () => {
  const { writer, pending } = manualWriter();
  const store = createFakeMapStore().as('ana');
  const refusing = { ...store, create: async () => ({ ok: false, error: 'too_many' }) };
  const { ctl, made } = setup(refusing as unknown as MapRepository, writer);
  await act(async () => {
    void ctl().ask('place', 'El pozo');
  });
  await settle();
  await act(async () => {
    pending[0]?.({ ok: true, value: mapOf() });
  });
  await settle();
  expect(ctl().notice).toStrictEqual({ kind: 'failed', text: mapErrorMessage('too_many') });
  expect(ctl().working).toBeNull();
  expect(made).toStrictEqual([]);
});

test('cancelling while the library is read stops there: the writer is never asked', async () => {
  const { writer, requests } = manualWriter();
  const store = createFakeMapStore().as('ana');
  let release: () => void = () => {};
  const slow = {
    ...store,
    list: () => new Promise((resolve) => (release = () => resolve(store.list()))),
  };
  const { ctl } = setup(slow as unknown as MapRepository, writer);
  await act(async () => {
    void ctl().ask('place', 'El pozo');
  });
  await act(async () => {
    ctl().cancel();
  });
  expect(ctl().notice).toStrictEqual({ kind: 'cancelled', text: CANCELLED_MESSAGE });
  await act(async () => {
    release();
  });
  await settle();
  expect(requests).toStrictEqual([]);
  expect(ctl().working).toBeNull();
});

test('cancelling the wait drops the answer when it comes', async () => {
  const { writer, pending } = manualWriter();
  const store = createFakeMapStore().as('ana');
  const create = vi.spyOn(store, 'create');
  const { ctl, made } = setup(store, writer);
  await act(async () => {
    void ctl().ask('place', 'El pozo');
  });
  await settle();
  await act(async () => {
    ctl().cancel();
  });
  await act(async () => {
    pending[0]?.({ ok: true, value: mapOf() });
  });
  await settle();
  expect(create).not.toHaveBeenCalled();
  expect(made).toStrictEqual([]);
});

test('says a notice of its own on request', async () => {
  const { writer } = manualWriter();
  const { ctl } = setup(createFakeMapStore().as('ana'), writer);
  await act(async () => {
    ctl().say('Algo falta');
  });
  expect(ctl().notice).toStrictEqual({ kind: 'failed', text: 'Algo falta' });
});
