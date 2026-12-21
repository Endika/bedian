import { describe, expect, test } from 'vitest';
import type { GmResult, StoryOpened } from '../../../../src/application/ai/GmGateway';
import { gmErrorMessage } from '../../../../src/application/ai/gmMessages';
import type { DossierResult } from '../../../../src/application/campaign/dossier/DossierRepository';
import { dossierErrorMessage } from '../../../../src/application/campaign/dossier/dossierMessages';
import type { SceneOutcome } from '../../../../src/application/campaign/play/bringGroup';
import {
  NO_FIRST_PLACE_MESSAGE,
  PREPARING_SCENE_MESSAGE,
  type StartAdventureDeps,
  startAdventure,
  TRIP_NOT_NOTED_MESSAGE,
} from '../../../../src/application/campaign/play/startAdventure';
import type { Trip } from '../../../../src/application/campaign/play/travel';
import { GM_THINKING } from '../../../../src/application/table/turnBanner';
import { id, makeLinkedDossier } from '../../../domain/campaign/dossier/dossierFixtures';

const MAP = id(90);
const owned = [{ id: MAP, name: 'Cripta', width: 10, height: 10, updatedAt: '' }];

type Setup = {
  current?: DossierResult<string | null>;
  dossier?: DossierResult<{
    dossier: ReturnType<typeof makeLinkedDossier> | null;
    version: 1;
  } | null>;
  trip?: SceneOutcome;
  story?: GmResult<StoryOpened>;
};

function setup(options: Setup = {}) {
  const trips: Trip[] = [];
  const said: string[] = [];
  let opened = 0;
  const deps: StartAdventureDeps = {
    dossiers: {
      currentScene: async () => options.current ?? { ok: true, value: null },
      load: async () =>
        options.dossier ?? { ok: true, value: { dossier: makeLinkedDossier(), version: 1 } },
    },
    gm: {
      openStory: async () => {
        opened += 1;
        return options.story ?? { ok: true, value: { narrated: 2 } };
      },
    },
    travel: async (trip) => {
      trips.push(trip);
      return (
        options.trip ?? {
          ok: true,
          message: 'ok',
          noted: true,
          arrival: { boardId: 'b1', created: true },
        }
      );
    },
    progress: (message) => said.push(message),
  };
  return { deps, trips, said, opened: () => opened };
}

describe('starting the adventure', () => {
  test('goes to the first place of the first scene, then has the story opened', async () => {
    const { deps, trips, said, opened } = setup();
    const outcome = await startAdventure(deps, 'c1', owned);
    expect(outcome).toStrictEqual({ ok: true, boardId: 'b1' });
    expect(trips).toHaveLength(1);
    expect(trips[0]).toMatchObject({ sceneId: id(1), mapId: MAP, placeName: 'El pozo' });
    expect(trips[0]?.encounters).toHaveLength(1);
    expect(said).toStrictEqual([PREPARING_SCENE_MESSAGE, GM_THINKING]);
    expect(opened()).toBe(1);
  });

  test('does not travel again when a scene is already the current one', async () => {
    const { deps, trips, opened } = setup({ current: { ok: true, value: id(1) } });
    expect(await startAdventure(deps, 'c1', owned)).toStrictEqual({ ok: true, boardId: null });
    expect(trips).toHaveLength(0);
    expect(opened()).toBe(1);
  });

  test('counts a story already open as done', async () => {
    const { deps } = setup({ story: { ok: false, error: 'already_begun' } });
    expect((await startAdventure(deps, 'c1', owned)).ok).toBe(true);
  });

  test('says why the opening failed and keeps the board it went to', async () => {
    const { deps } = setup({ story: { ok: false, error: 'timeout' } });
    expect(await startAdventure(deps, 'c1', owned)).toStrictEqual({
      ok: false,
      message: gmErrorMessage('timeout'),
      boardId: 'b1',
    });
  });

  test('passes the spent cap to the message of a failed opening', async () => {
    const story = { ok: false, error: 'out_of_budget', scope: 'daily' } as const;
    const { deps } = setup({ story });
    const outcome = await startAdventure(deps, 'c1', owned);
    expect(outcome).toMatchObject({ ok: false, message: gmErrorMessage('out_of_budget', 'daily') });
  });

  test('stops when the trip fails, without opening the story', async () => {
    const { deps, opened } = setup({ trip: { ok: false, message: 'no map', noted: false } });
    expect(await startAdventure(deps, 'c1', owned)).toStrictEqual({
      ok: false,
      message: 'no map',
      boardId: null,
    });
    expect(opened()).toBe(0);
  });

  test('stops when the scene could not be noted', async () => {
    const trip = {
      ok: true,
      message: 'ok',
      noted: false,
      arrival: { boardId: 'b1', created: false },
    };
    const { deps, opened } = setup({ trip });
    expect(await startAdventure(deps, 'c1', owned)).toStrictEqual({
      ok: false,
      message: TRIP_NOT_NOTED_MESSAGE,
      boardId: 'b1',
    });
    expect(opened()).toBe(0);
  });

  test('knows no board when the trip says none', async () => {
    const { deps } = setup({ trip: { ok: true, message: 'ok', noted: false } });
    expect(await startAdventure(deps, 'c1', owned)).toMatchObject({ ok: false, boardId: null });
  });

  test.each([
    ['the dossier is empty', { ok: true, value: null }],
    ['the dossier cannot be read', { ok: true, value: { dossier: null, version: 1 } }],
  ] as const)('says there is no first place when %s', async (_name, dossier) => {
    const { deps, trips } = setup({ dossier });
    expect(await startAdventure(deps, 'c1', owned)).toStrictEqual({
      ok: false,
      message: NO_FIRST_PLACE_MESSAGE,
      boardId: null,
    });
    expect(trips).toHaveLength(0);
  });

  test('says there is no first place when its map is not in the library', async () => {
    const { deps } = setup();
    expect(await startAdventure(deps, 'c1', [])).toMatchObject({
      ok: false,
      message: NO_FIRST_PLACE_MESSAGE,
      boardId: null,
    });
  });

  test('says when the current scene or the dossier cannot be read', async () => {
    const first = setup({ current: { ok: false, error: 'network' } });
    expect(await startAdventure(first.deps, 'c1', owned)).toStrictEqual({
      ok: false,
      message: dossierErrorMessage('network'),
      boardId: null,
    });
    const second = setup({ dossier: { ok: false, error: 'forbidden' } });
    expect(await startAdventure(second.deps, 'c1', owned)).toStrictEqual({
      ok: false,
      message: dossierErrorMessage('forbidden'),
      boardId: null,
    });
  });
});
