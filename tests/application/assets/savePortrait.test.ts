import { describe, expect, test } from 'vitest';
import { CUT_FAILED_MESSAGE, savePortrait } from '../../../src/application/assets/savePortrait';
import { characterErrorMessage } from '../../../src/application/character/messages';
import { fighterCharacter } from '../../domain/character/creationFixtures';
import { createFakeAssetGatewayStore } from '../../fakes/fakeAssetGateway';
import { createFakeCharacterStore } from '../../fakes/fakeCharacters';
import { createFakeUploads } from '../../fakes/fakeUploads';

const ID = '11111111-1111-4111-8111-111111111111';
const crop = { sourceX: 0, sourceY: 0, sourceSide: 100, size: 256 };
const image = {} as CanvasImageSource;

async function setup() {
  const files = createFakeAssetGatewayStore();
  const uploads = createFakeUploads(files, 'ana');
  const store = createFakeCharacterStore();
  const characters = store.as('ana');
  await characters.create(fighterCharacter({ id: ID }), 'srd-5.2');
  const stages: string[] = [];
  const run = (repository = characters) =>
    savePortrait({ assets: files.as('ana'), ...uploads }, repository, ID, image, crop, (stage) =>
      stages.push(stage),
    );
  return { files, uploads, characters, stages, run };
}

describe('saving a portrait', () => {
  test('cuts it, sends it as a portrait and gives it to the character', async () => {
    const { files, uploads, characters, run } = await setup();
    const saved = await run();
    expect(saved.ok).toBe(true);
    const [row] = files.store.rows;
    expect(row?.kind).toBe('portrait');
    expect(saved).toStrictEqual({ ok: true, assetId: row?.id });
    expect(uploads.cuts).toStrictEqual([crop]);
    expect(await characters.portrait(ID)).toStrictEqual({ ok: true, value: row?.id });
  });

  test('says so when the picture cannot be cut, and sends nothing', async () => {
    const { files, uploads, characters, run } = await setup();
    uploads.failNextCut();
    expect(await run()).toStrictEqual({ ok: false, message: CUT_FAILED_MESSAGE });
    expect(files.store.rows).toStrictEqual([]);
    expect(await characters.portrait(ID)).toStrictEqual({ ok: true, value: null });
  });

  test('says what went wrong when the upload fails, and leaves the character as it was', async () => {
    const { uploads, characters, run } = await setup();
    uploads.failNextPut();
    const given: string[] = [];
    const saved = await run({
      ...characters,
      setPortrait: (id, assetId) => {
        given.push(id);
        return characters.setPortrait(id, assetId);
      },
    });
    expect(given).toStrictEqual([]);
    expect(saved).toStrictEqual({
      ok: false,
      message: 'El mensajero no ha podido llegar al baúl: revisa la conexión e inténtalo de nuevo.',
    });
    expect(await characters.portrait(ID)).toStrictEqual({ ok: true, value: null });
  });

  test('says what went wrong when the character refuses it', async () => {
    const { characters, run } = await setup();
    const refusing = {
      ...characters,
      setPortrait: async () => ({ ok: false, error: 'not_found' }) as const,
    };
    expect(await run(refusing as typeof characters)).toStrictEqual({
      ok: false,
      message: characterErrorMessage('not_found'),
    });
  });
});
