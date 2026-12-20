import { act, cleanup, render } from '@testing-library/preact';
import { afterEach, expect, test } from 'vitest';
import {
  MAP_LIMIT,
  type MapDraft,
  type MapRepository,
  type MapStoreResult,
  type MapSummary,
  type SavedMap,
} from '../../../../src/application/board/MapRepository';
import { mapErrorMessage } from '../../../../src/application/board/messages';
import type {
  CampaignWriter,
  GeneratedMap,
  WriterResult,
} from '../../../../src/application/campaign/dossier/CampaignWriter';
import { hiddenMessage } from '../../../../src/application/campaign/dossier/hiddenMessage';
import type { Shelf } from '../../../../src/application/campaign/dossier/placeMap';
import {
  cancelledButKeptMessage,
  unsavedMapMessage,
} from '../../../../src/application/campaign/dossier/placeMapMessages';
import { mapWriterErrorMessage } from '../../../../src/application/campaign/dossier/writerMessages';
import type { Services } from '../../../../src/application/services';
import {
  CANCELLED_MESSAGE,
  useMapGeneration,
} from '../../../../src/ui/campaign/dossier/useMapGeneration';
import { ServicesProvider } from '../../../../src/ui/services/ServicesProvider';
import { mapOf, RAW_SECRET_PLAN } from '../../../application/board/generated/generatedMapFixtures';
import { createFakeMapStore } from '../../../fakes/fakeMaps';

afterEach(cleanup);

type Hook = ReturnType<typeof useMapGeneration>;

const roomy: Shelf = { status: 'ready', maps: [], total: 0 };
const UNKNOWN = mapWriterErrorMessage({ ok: false, error: 'unknown' });

function setup(maps: MapRepository, writer: CampaignWriter, shelf: Shelf = roomy) {
  const made: [string, MapSummary][] = [];
  const stray: MapSummary[] = [];
  const hook: { current: Hook | null } = { current: null };
  function Probe() {
    hook.current = useMapGeneration('campaign', shelf, {
      onMade: (placeId, map) => made.push([placeId, map]),
      onStray: (map) => stray.push(map),
    });
    return null;
  }
  render(
    <ServicesProvider services={{ writer, maps } as unknown as Services}>
      <Probe />
    </ServicesProvider>,
  );
  const ctl = () => hook.current as Hook;
  return { made, stray, ctl };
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

/** A store whose calls wait to be let go, one by one. */
function gated(maps: MapRepository) {
  const waiting: { create: (() => void)[]; outline: (() => void)[] } = { create: [], outline: [] };
  const calls: string[] = [];
  const repo = {
    ...maps,
    outline: () => {
      calls.push('outline');
      return new Promise<ReturnType<MapRepository['outline']> extends Promise<infer R> ? R : never>(
        (resolve) => waiting.outline.push(() => resolve(maps.outline() as never)),
      );
    },
    create: (draft: MapDraft) => {
      calls.push(`create:${draft.id}`);
      return new Promise<MapStoreResult<SavedMap>>((resolve) =>
        waiting.create.push(() => resolve(maps.create(draft))),
      );
    },
  } as unknown as MapRepository;
  return { repo, waiting, calls };
}

const ask = (ctl: () => Hook, placeId = 'place', request = 'El pozo') =>
  act(async () => {
    void ctl().ask(placeId, request, 'El pozo');
  });

test('asks the writer once while a map is being drawn', async () => {
  const { writer, requests } = manualWriter();
  const { ctl } = setup(createFakeMapStore().as('ana'), writer);
  await act(async () => {
    void ctl().ask('place', 'El pozo', 'El pozo');
    void ctl().ask('other', 'La torre', 'La torre');
  });
  await settle();
  await ask(ctl, 'other', 'La torre');
  expect(requests).toStrictEqual([{ campaignId: 'campaign', request: 'El pozo', secrets: false }]);
  expect(ctl().working).toBe('place');
});

test('keeps the map in the library and says which one it is', async () => {
  const { writer, pending } = manualWriter();
  const maps = createFakeMapStore().as('ana');
  const { ctl, made, stray } = setup(maps, writer);
  await ask(ctl);
  await settle();
  await act(async () => pending[0]?.({ ok: true, value: mapOf() }));
  await settle();
  const listed = await maps.list();
  if (!listed.ok) throw new Error('no list');
  const [stored] = listed.value.maps;
  expect(listed.value.maps).toHaveLength(1);
  expect(made).toStrictEqual([['place', stored]]);
  expect(stray).toStrictEqual([]);
  expect(stored?.name).toBe('Cripta del pantano');
  expect(ctl().working).toBeNull();
  expect(ctl().notice).toBeNull();
  expect(ctl().unsaved).toBe(false);
});

const askWithSecrets = (ctl: () => Hook) =>
  act(async () => {
    void ctl().ask('place', 'El pozo', 'El pozo', true);
  });
const secretMap = () => mapOf(RAW_SECRET_PLAN, true);

test('asks for traps and secrets only when told to, and says how many the map has once it is kept', async () => {
  const { writer, pending, requests } = manualWriter();
  const { ctl, made } = setup(createFakeMapStore().as('ana'), writer);
  await askWithSecrets(ctl);
  await settle();
  expect(requests).toStrictEqual([{ campaignId: 'campaign', request: 'El pozo', secrets: true }]);
  await act(async () => pending[0]?.({ ok: true, value: secretMap() }));
  await settle();
  expect(made).toHaveLength(1);
  expect(ctl().notice).toStrictEqual({ kind: 'hidden', text: hiddenMessage(secretMap().map) });
  expect(ctl().notice?.text).toContain('3 trampas y secretos');
  await ask(ctl);
  await settle();
  expect(ctl().notice).toBeNull();
});

test('says how many there are after a retry that keeps the map, as it would have the first time', async () => {
  const { writer, pending } = manualWriter();
  const store = createFakeMapStore().as('ana');
  let refuse = true;
  const flaky = {
    ...store,
    create: (draft: MapDraft) =>
      refuse ? Promise.resolve({ ok: false, error: 'network' }) : store.create(draft),
  } as unknown as MapRepository;
  const { ctl } = setup(flaky, writer);
  await askWithSecrets(ctl);
  await settle();
  await act(async () => pending[0]?.({ ok: true, value: secretMap() }));
  await settle();
  expect(ctl().notice?.kind).toBe('failed');
  refuse = false;
  await act(async () => {
    void ctl().retrySave();
  });
  await settle();
  expect(ctl().notice).toStrictEqual({ kind: 'hidden', text: hiddenMessage(secretMap().map) });
});

test('says nothing of them when the wait was cancelled and the map was kept anyway', async () => {
  const { writer, pending } = manualWriter();
  const { repo, waiting } = gated(createFakeMapStore().as('ana'));
  const { ctl } = setup(repo, writer);
  await askWithSecrets(ctl);
  await settle();
  await act(async () => pending[0]?.({ ok: true, value: secretMap() }));
  await settle();
  await act(async () => ctl().cancel());
  await act(async () => waiting.create[0]?.());
  await settle();
  expect(ctl().notice?.kind).toBe('cancelled');
});

test('tells why the writer failed, and frees the place', async () => {
  const { writer, pending } = manualWriter();
  const { ctl, made } = setup(createFakeMapStore().as('ana'), writer);
  await ask(ctl);
  await settle();
  await act(async () => pending[0]?.({ ok: false, error: 'timeout' }));
  await settle();
  expect(ctl().notice).toStrictEqual({
    kind: 'failed',
    text: mapWriterErrorMessage({ ok: false, error: 'timeout' }),
  });
  expect(ctl().working).toBeNull();
  expect(made).toStrictEqual([]);
  await ask(ctl);
  await settle();
  expect(ctl().working).toBe('place');
});

test('a shelf that says the library is full stops it before the writer, with no read of the library', async () => {
  const { writer, requests } = manualWriter();
  const { repo, calls } = gated(createFakeMapStore().as('ana'));
  const full: Shelf = { status: 'ready', maps: [], total: MAP_LIMIT };
  const { ctl } = setup(repo, writer, full);
  await ask(ctl);
  await settle();
  expect(requests).toStrictEqual([]);
  expect(calls).toStrictEqual([]);
  expect(ctl().notice).toStrictEqual({ kind: 'failed', text: mapErrorMessage('too_many') });
  expect(ctl().working).toBeNull();
});

test('with no shelf yet it reads the outline of the library, and a full one stops it too', async () => {
  const { writer, requests } = manualWriter();
  const store = createFakeMapStore().as('ana');
  const full = {
    ...store,
    outline: async () => ({ ok: true, value: { maps: [], total: MAP_LIMIT } }),
  };
  const { ctl } = setup(full as unknown as MapRepository, writer, { status: 'loading' });
  await ask(ctl);
  await settle();
  expect(requests).toStrictEqual([]);
  expect(ctl().notice?.text).toBe(mapErrorMessage('too_many'));
});

test('a library that cannot be read is told too, and the writer is not asked', async () => {
  const { writer, requests } = manualWriter();
  const { ctl } = setup(createFakeMapStore({ failWith: 'network' }).as('ana'), writer, {
    status: 'failed',
    message: 'x',
  });
  await ask(ctl);
  await settle();
  expect(requests).toStrictEqual([]);
  expect(ctl().notice?.text).toBe(mapErrorMessage('network'));
});

test('a map that the library refuses is kept, and kept again on request, as the same map', async () => {
  const { writer, pending } = manualWriter();
  const store = createFakeMapStore().as('ana');
  let refuse = true;
  const attempts: string[] = [];
  const flaky = {
    ...store,
    create: (draft: MapDraft) => {
      attempts.push(draft.id);
      return refuse ? Promise.resolve({ ok: false, error: 'network' }) : store.create(draft);
    },
  } as unknown as MapRepository;
  const { ctl, made } = setup(flaky, writer);
  await ask(ctl);
  await settle();
  await act(async () => pending[0]?.({ ok: true, value: mapOf() }));
  await settle();
  expect(ctl().notice).toStrictEqual({
    kind: 'failed',
    text: unsavedMapMessage('El pozo', mapErrorMessage('network')),
  });
  expect(ctl().unsaved).toBe(true);
  expect(ctl().working).toBeNull();
  expect(made).toStrictEqual([]);

  refuse = false;
  await act(async () => {
    void ctl().retrySave();
  });
  await settle();
  expect(ctl().unsaved).toBe(false);
  expect(ctl().notice).toBeNull();
  expect(attempts).toHaveLength(2);
  expect(attempts[1]).toBe(attempts[0]);
  expect(made).toHaveLength(1);
  expect(made[0]?.[0]).toBe('place');
  expect(made[0]?.[1].id).toBe(attempts[0]);
  expect(pending).toHaveLength(1);
});

test('a retry that fails again keeps the map to try once more, and a retry needs a map to keep', async () => {
  const { writer, pending } = manualWriter();
  const store = createFakeMapStore().as('ana');
  const refusing = { ...store, create: async () => ({ ok: false, error: 'too_many' }) };
  const { ctl, made } = setup(refusing as unknown as MapRepository, writer);
  await act(async () => {
    void ctl().retrySave();
  });
  expect(ctl().working).toBeNull();
  await ask(ctl);
  await settle();
  await act(async () => pending[0]?.({ ok: true, value: mapOf() }));
  await settle();
  await act(async () => {
    void ctl().retrySave();
  });
  await settle();
  expect(ctl().unsaved).toBe(true);
  expect(ctl().notice?.text).toBe(unsavedMapMessage('El pozo', mapErrorMessage('too_many')));
  expect(made).toStrictEqual([]);
});

test('a map that is not kept blocks drawing another one until it is kept or given up', async () => {
  const { writer, pending, requests } = manualWriter();
  const store = createFakeMapStore().as('ana');
  const refusing = { ...store, create: async () => ({ ok: false, error: 'network' }) };
  const { ctl } = setup(refusing as unknown as MapRepository, writer);
  await ask(ctl);
  await settle();
  await act(async () => pending[0]?.({ ok: true, value: mapOf() }));
  await settle();
  await ask(ctl, 'other', 'La torre');
  await settle();
  expect(requests).toHaveLength(1);
  expect(ctl().working).toBeNull();
  expect(ctl().unsaved).toBe(true);
  await act(async () => ctl().discard());
  expect(ctl().unsaved).toBe(false);
  expect(ctl().notice).toBeNull();
  await act(async () => {
    void ctl().retrySave();
  });
  expect(ctl().working).toBeNull();
  await ask(ctl, 'other', 'La torre');
  await settle();
  expect(requests).toHaveLength(2);
  expect(ctl().working).toBe('other');
});

test('a retry is ignored while another one is going on', async () => {
  const { writer, pending } = manualWriter();
  const store = createFakeMapStore().as('ana');
  const calls: string[] = [];
  const releases: (() => void)[] = [];
  const flaky = {
    ...store,
    create: (draft: MapDraft) => {
      calls.push(draft.id);
      if (calls.length === 1) return Promise.resolve({ ok: false, error: 'network' });
      return new Promise((resolve) => releases.push(() => resolve(store.create(draft))));
    },
  } as unknown as MapRepository;
  const { ctl, made } = setup(flaky, writer);
  await ask(ctl);
  await settle();
  await act(async () => pending[0]?.({ ok: true, value: mapOf() }));
  await settle();
  await act(async () => {
    void ctl().retrySave();
  });
  await act(async () => {
    void ctl().retrySave();
  });
  expect(calls).toHaveLength(2);
  expect(ctl().working).toBe('place');
  await act(async () => releases[0]?.());
  await settle();
  expect(made).toHaveLength(1);
});

test('a save that went through but whose answer was lost is found saved on retry, once', async () => {
  const { writer, pending } = manualWriter();
  const store = createFakeMapStore().as('ana');
  let lose = true;
  const lossy = {
    ...store,
    create: async (draft: MapDraft) => {
      const result = await store.create(draft);
      return lose ? { ok: false, error: 'network' } : result;
    },
  } as unknown as MapRepository;
  const { ctl, made } = setup(lossy, writer);
  await ask(ctl);
  await settle();
  await act(async () => pending[0]?.({ ok: true, value: mapOf() }));
  await settle();
  expect(ctl().unsaved).toBe(true);
  lose = false;
  await act(async () => {
    void ctl().retrySave();
  });
  await settle();
  const listed = await store.list();
  expect(listed.ok && listed.value.maps).toHaveLength(1);
  expect(made).toHaveLength(1);
  expect(made[0]?.[1].id).toBe(listed.ok && listed.value.maps[0]?.id);
  expect(ctl().unsaved).toBe(false);
});

test('cancelling while the library is read stops there, and the late answer frees nothing of the next call', async () => {
  const { writer, requests } = manualWriter();
  const { repo, waiting } = gated(createFakeMapStore().as('ana'));
  const { ctl } = setup(repo, writer, { status: 'loading' });
  await ask(ctl, 'first');
  await act(async () => ctl().cancel());
  expect(ctl().notice).toStrictEqual({ kind: 'cancelled', text: CANCELLED_MESSAGE });
  expect(ctl().working).toBeNull();
  await ask(ctl, 'second');
  expect(ctl().working).toBe('second');
  await act(async () => waiting.outline[0]?.());
  await settle();
  expect(requests).toStrictEqual([]);
  expect(ctl().working).toBe('second');
  await act(async () => waiting.outline[1]?.());
  await settle();
  expect(requests).toHaveLength(1);
});

test('cancelling the wait drops the answer of the writer when it comes', async () => {
  const { writer, pending } = manualWriter();
  const store = createFakeMapStore().as('ana');
  const { repo, calls } = gated(store);
  const { ctl, made, stray } = setup(repo, writer);
  await ask(ctl);
  await settle();
  await act(async () => ctl().cancel());
  await act(async () => pending[0]?.({ ok: true, value: mapOf() }));
  await settle();
  expect(calls).toStrictEqual([]);
  expect(made).toStrictEqual([]);
  expect(stray).toStrictEqual([]);
});

test('cancelling while the map is being kept leaves it in the library, unlinked, and says so', async () => {
  const { writer, pending } = manualWriter();
  const store = createFakeMapStore().as('ana');
  const { repo, waiting } = gated(store);
  const { ctl, made, stray } = setup(repo, writer);
  await ask(ctl);
  await settle();
  await act(async () => pending[0]?.({ ok: true, value: mapOf() }));
  await settle();
  expect(waiting.create).toHaveLength(1);
  await act(async () => ctl().cancel());
  await act(async () => waiting.create[0]?.());
  await settle();
  const listed = await store.list();
  expect(listed.ok && listed.value.maps).toHaveLength(1);
  expect(made).toStrictEqual([]);
  expect(stray).toStrictEqual([listed.ok && listed.value.maps[0]]);
  expect(ctl().notice).toStrictEqual({
    kind: 'cancelled',
    text: cancelledButKeptMessage('Cripta del pantano'),
  });
  expect(ctl().working).toBeNull();
  expect(ctl().unsaved).toBe(false);
});

test('a cancelled call that keeps its map does not touch the call that came after it', async () => {
  const { writer, pending } = manualWriter();
  const { repo, waiting } = gated(createFakeMapStore().as('ana'));
  const { ctl, made, stray } = setup(repo, writer);
  await ask(ctl, 'first');
  await settle();
  await act(async () => pending[0]?.({ ok: true, value: mapOf() }));
  await settle();
  await act(async () => ctl().cancel());
  await ask(ctl, 'second');
  await settle();
  await act(async () => waiting.create[0]?.());
  await settle();
  expect(stray).toHaveLength(1);
  expect(made).toStrictEqual([]);
  expect(ctl().working).toBe('second');
  expect(ctl().notice).toBeNull();
});

test('a cancelled call whose map is refused says nothing', async () => {
  const { writer, pending } = manualWriter();
  const store = createFakeMapStore().as('ana');
  let release: () => void = () => {};
  const refusing = {
    ...store,
    create: () =>
      new Promise((resolve) => (release = () => resolve({ ok: false, error: 'network' }))),
  };
  const { ctl, stray } = setup(refusing as unknown as MapRepository, writer);
  await ask(ctl);
  await settle();
  await act(async () => pending[0]?.({ ok: true, value: mapOf() }));
  await settle();
  await act(async () => ctl().cancel());
  await act(async () => release());
  await settle();
  expect(stray).toStrictEqual([]);
  expect(ctl().unsaved).toBe(false);
  expect(ctl().notice).toStrictEqual({ kind: 'cancelled', text: CANCELLED_MESSAGE });
});

test.each([
  ['the library read', 'outline'],
  ['the writer', 'draftMap'],
  ['the keeping of the map', 'create'],
] as const)('a rejection of %s frees the place and says it is unknown', async (_where, which) => {
  const store = createFakeMapStore().as('ana');
  const boom = () => Promise.reject(new Error('boom'));
  const maps = { ...store, ...(which === 'draftMap' ? {} : { [which]: boom }) };
  const writer = {
    draftMap: which === 'draftMap' ? boom : async () => ({ ok: true, value: mapOf() }),
  } as unknown as CampaignWriter;
  const { ctl, made } = setup(maps as unknown as MapRepository, writer, { status: 'loading' });
  await ask(ctl);
  await settle();
  await settle();
  expect(ctl().notice).toStrictEqual({ kind: 'failed', text: UNKNOWN });
  expect(ctl().working).toBeNull();
  expect(made).toStrictEqual([]);
  await ask(ctl);
  expect(ctl().working).toBe('place');
});

test('says a notice of its own on request', async () => {
  const { writer } = manualWriter();
  const { ctl } = setup(createFakeMapStore().as('ana'), writer);
  await act(async () => ctl().say('Algo falta'));
  expect(ctl().notice).toStrictEqual({ kind: 'failed', text: 'Algo falta' });
});
