import { describe, expect, test } from 'vitest';
import type { MapSummary } from '../../../../src/application/board/MapRepository';
import { dossierErrorMessage } from '../../../../src/application/campaign/dossier/dossierMessages';
import {
  giveMapAndGo,
  lastMapRequest,
  PLACE_GONE_MESSAGE,
  placeWithoutMap,
} from '../../../../src/application/campaign/play/mapWanted';
import type { Trip } from '../../../../src/application/campaign/play/travel';
import type { EventContent, GameEvent } from '../../../../src/application/gamelog/GameEvent';
import type { Dossier } from '../../../../src/domain/campaign/dossier/Dossier';
import { id, makeLinkedDossier } from '../../../domain/campaign/dossier/dossierFixtures';
import { createFakeCampaignStore } from '../../../fakes/fakeCampaigns';
import { createFakeDossierStore } from '../../../fakes/fakeDossiers';

const CAMPAIGN = 'c0000000-0000-4000-8000-000000000001';
const MAP = id(91);

const event = (seq: number, content: EventContent): GameEvent => ({
  seq,
  actor: { kind: 'ai_gm' },
  visibility: 'gm',
  createdAt: '2026-12-24T10:00:00.000Z',
  content,
});
const wanted = (seq: number, placeId: string, companionIds: string[] = []) =>
  event(seq, { kind: 'map_wanted', placeId, companionIds });
const said = (seq: number) => event(seq, { kind: 'narration', text: 'Partís.', speaker: null });
const session = (seq: number, step: 'start' | 'end') =>
  event(seq, { kind: 'session', step, number: 1 });

describe('the map the story waits for', () => {
  test('is the last one it asked for, whatever was said since', () => {
    const fight = event(5, {
      kind: 'combat',
      step: 'start',
      round: 1,
      combatId: 'c1',
    } as unknown as EventContent);
    const told = [
      wanted(1, 'a'),
      wanted(2, 'c'),
      wanted(3, 'b', ['mara']),
      session(4, 'end'),
      fight,
    ];
    expect(lastMapRequest([...told, said(6)])).toStrictEqual({
      seq: 3,
      placeId: 'b',
      companionIds: ['mara'],
    });
  });

  test('is none when it asked for none, or before the session of now', () => {
    expect(lastMapRequest([said(1)])).toBeNull();
    expect(lastMapRequest([wanted(1, 'a'), session(2, 'start'), said(3)])).toBeNull();
  });
});

describe('the place that waits', () => {
  const dossier = makeLinkedDossier();
  const place = dossier.places[0] as Dossier['places'][number];
  const map = { id: place.mapId, name: 'Pozo' } as MapSummary;

  test('is there until its map is in the library', () => {
    expect(placeWithoutMap(dossier, place.id, [])).toBe(place);
    expect(placeWithoutMap(dossier, place.id, [map])).toBeNull();
  });

  test('is none when the dossier has no such place', () => {
    expect(placeWithoutMap(dossier, 'gone', [])).toBeNull();
  });
});

describe('giving a place its map', () => {
  async function table(dossier: Dossier | null, reply: { ok: boolean; boardId?: string }) {
    const campaigns = createFakeCampaignStore();
    const dossiers = createFakeDossierStore({ campaigns }).as('gm');
    const trips: Trip[] = [];
    let held = dossier && { dossier, version: 7, updatedAt: '' };
    const saves: unknown[] = [];
    const give = (placeId: string, failing?: 'load' | 'save', companionIds?: string[]) =>
      giveMapAndGo(
        {
          dossiers: {
            ...dossiers,
            load: async () =>
              failing === 'load' ? { ok: false, error: 'network' } : { ok: true, value: held },
            save: async (...args) => {
              saves.push(args);
              if (failing === 'save') return { ok: false, error: 'conflict' };
              held = { dossier: args[1], version: 8, updatedAt: '' };
              return { ok: true, value: 8 };
            },
          } as typeof dossiers,
          travel: async (trip) => {
            trips.push(trip);
            return {
              ok: reply.ok,
              message: 'No se pudo.',
              noted: reply.ok,
              ...(reply.boardId ? { arrival: { boardId: reply.boardId, created: true } } : {}),
            };
          },
        },
        CAMPAIGN,
        placeId,
        MAP,
        companionIds,
      );
    return { give, trips, saves };
  }
  const dossier = makeLinkedDossier();
  const place = dossier.places[0] as Dossier['places'][number];
  const [scene] = dossier.scenes;
  const other = { ...dossier.encounters[0]!, id: id(77), placeId: null };

  test('keeps it in the dossier and takes the party there, with who and what is in it', async () => {
    const { give, trips, saves } = await table(
      { ...dossier, encounters: [...dossier.encounters, other] },
      { ok: true, boardId: 'b1' },
    );
    expect(await give(place.id)).toStrictEqual({ ok: true, boardId: 'b1' });
    expect(saves).toMatchObject([[CAMPAIGN, { places: [{ id: place.id, mapId: MAP }] }, 7]]);
    expect(trips).toStrictEqual([
      {
        sceneId: scene?.id,
        mapId: MAP,
        placeName: place.name,
        encounters: dossier.encounters,
        people: [{ name: dossier.npcs[0]?.name }],
        companionIds: [],
      },
    ]);
  });

  test('goes to a place that no scene holds, with nobody in it', async () => {
    const { give, trips } = await table({ ...dossier, scenes: [] }, { ok: true });
    expect(await give(place.id)).toStrictEqual({ ok: true, boardId: null });
    expect(trips).toMatchObject([{ sceneId: null, people: [] }]);
  });

  test('takes along the people of the story who were going', async () => {
    const { give, trips } = await table(dossier, { ok: true });
    await give(place.id, undefined, ['mara']);
    expect(trips).toMatchObject([{ companionIds: ['mara'] }]);
  });

  test('says why when the party could not go', async () => {
    const { give } = await table(dossier, { ok: false });
    expect(await give(place.id)).toStrictEqual({ ok: false, message: 'No se pudo.' });
  });

  test('goes nowhere when the dossier cannot be read or kept', async () => {
    const { give, trips } = await table(dossier, { ok: true });
    expect(await give(place.id, 'load')).toStrictEqual({
      ok: false,
      message: dossierErrorMessage('network'),
    });
    expect(await give(place.id, 'save')).toStrictEqual({
      ok: false,
      message: dossierErrorMessage('conflict'),
    });
    expect(trips).toStrictEqual([]);
  });

  test('goes nowhere when the place is not there any more', async () => {
    const gone = { ok: false, message: PLACE_GONE_MESSAGE };
    const { give, saves } = await table(dossier, { ok: true });
    expect(await give('gone')).toStrictEqual(gone);
    expect(saves).toStrictEqual([]);
    expect(await (await table(null, { ok: true })).give(place.id)).toStrictEqual(gone);
  });
});
