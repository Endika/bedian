import { describe, expect, test } from 'vitest';
import type {
  AssetGateway,
  AssetResult,
  UploadTicket,
} from '../../../src/application/assets/AssetGateway';
import type { ImageSource } from '../../../src/application/assets/ImageEncoder';
import { assetErrorMessage, compressErrorMessage } from '../../../src/application/assets/messages';
import {
  assetUrl,
  SEND_FAILED_MESSAGE,
  STAGE_LABELS,
  type UploadStage,
  uploadImage,
} from '../../../src/application/assets/uploadImage';
import { createFakeAssetGatewayStore } from '../../fakes/fakeAssetGateway';
import { createFakeUploads } from '../../fakes/fakeUploads';

const ascii = (text: string) => [...text].map((char) => char.charCodeAt(0));
const be32 = (n: number) => [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];

const pngSource = (width: number, height: number): ImageSource => {
  const bytes = new Uint8Array([
    0x89,
    0x50,
    0x4e,
    0x47,
    0x0d,
    0x0a,
    0x1a,
    0x0a,
    ...be32(13),
    ...ascii('IHDR'),
    ...be32(width),
    ...be32(height),
    8,
    6,
    0,
    0,
    0,
  ]);
  return { size: bytes.length, head: async (n) => bytes.subarray(0, n), all: async () => bytes };
};

const ID = 'b0000000-0000-4000-8000-000000000001';

function setup() {
  const files = createFakeAssetGatewayStore();
  const uploads = createFakeUploads(files, 'ana');
  const stages: UploadStage[] = [];
  const tools = { assets: files.as('ana'), ...uploads };
  return { files, uploads, stages, tools, onStage: (stage: UploadStage) => stages.push(stage) };
}

describe('uploadImage', () => {
  test('prepares, sends and checks a picture, and answers with the stored file', async () => {
    const { files, uploads, stages, tools, onStage } = setup();
    const outcome = await uploadImage(tools, pngSource(4000, 3000), 'image', onStage);
    expect(outcome).toStrictEqual({
      ok: true,
      asset: { id: ID, kind: 'image', bytes: 1000, width: 2560, height: 1920 },
    });
    expect(stages).toStrictEqual(['preparing', 'sending', 'checking']);
    expect(uploads.sent).toStrictEqual([
      {
        url: expect.stringContaining(`u/ana/${ID}.webp`),
        headers: { 'Content-Type': 'image/webp', 'Cache-Control': 'private, max-age=3600' },
        bytes: 1000,
      },
    ]);
    expect(files.store.rows.map((row) => row.status)).toStrictEqual(['ready']);
  });

  test('passes the options of the compression on', async () => {
    const { tools, onStage } = setup();
    const outcome = await uploadImage(tools, pngSource(4000, 3000), 'image', onStage, {
      maxSide: 1000,
    });
    expect(outcome).toMatchObject({ ok: true, asset: { width: 1000, height: 750 } });
  });

  test('asks for the kind it was given', async () => {
    const { files, tools, onStage } = setup();
    await uploadImage(tools, pngSource(400, 300), 'portrait', onStage);
    expect(files.store.rows[0]?.kind).toBe('portrait');
  });

  test('says a file that cannot be prepared and goes no further', async () => {
    const { uploads, stages, tools, onStage } = setup();
    const junk: ImageSource = {
      size: 4,
      head: async () => new Uint8Array([1, 2, 3, 4]),
      all: async () => new Uint8Array(4),
    };
    expect(await uploadImage(tools, junk, 'image', onStage)).toStrictEqual({
      ok: false,
      message: compressErrorMessage('unsupported_type'),
    });
    expect(stages).toStrictEqual(['preparing']);
    expect(uploads.sent).toStrictEqual([]);
  });

  test('says why the server refused a place for the file', async () => {
    const { stages, tools, onStage } = setup();
    const refusing: AssetGateway = {
      ...tools.assets,
      requestUpload: async () => ({ ok: false, error: 'quota_exceeded' }),
    };
    const outcome = await uploadImage(
      { ...tools, assets: refusing },
      pngSource(400, 300),
      'image',
      onStage,
    );
    expect(outcome).toStrictEqual({ ok: false, message: assetErrorMessage('quota_exceeded') });
    expect(stages).toStrictEqual(['preparing', 'sending']);
  });

  test('says so when the file did not reach the bucket, and does not ask the server to check it', async () => {
    const { files, uploads, stages, tools, onStage } = setup();
    uploads.failNextPut();
    const outcome = await uploadImage(tools, pngSource(400, 300), 'image', onStage);
    expect(outcome).toStrictEqual({ ok: false, message: SEND_FAILED_MESSAGE });
    expect(stages).toStrictEqual(['preparing', 'sending']);
    expect(files.store.calls.filter((call) => call.startsWith('ready'))).toStrictEqual([]);
  });

  test('says why the server did not accept what arrived', async () => {
    const { stages, tools, onStage } = setup();
    const doubting: AssetGateway = {
      ...tools.assets,
      confirmUpload: async () => ({ ok: false, error: 'rejected' }),
    };
    const outcome = await uploadImage(
      { ...tools, assets: doubting },
      pngSource(400, 300),
      'image',
      onStage,
    );
    expect(outcome).toStrictEqual({ ok: false, message: assetErrorMessage('rejected') });
    expect(stages).toStrictEqual(['preparing', 'sending', 'checking']);
  });

  test('tells the server the size the bytes really have', async () => {
    const { tools, onStage } = setup();
    const asked: unknown[] = [];
    const spying: AssetGateway = {
      ...tools.assets,
      requestUpload: async (request) => {
        asked.push(request);
        return tools.assets.requestUpload(request);
      },
    };
    await uploadImage({ ...tools, assets: spying }, pngSource(4000, 3000), 'image', onStage);
    expect(asked).toStrictEqual([
      { kind: 'image', type: 'image/webp', bytes: 1000, width: 2560, height: 1920 },
    ]);
  });

  test('has a label for each stage', () => {
    expect(STAGE_LABELS).toStrictEqual({
      preparing: 'El copista prepara la imagen…',
      sending: 'Llevando la imagen al baúl…',
      checking: 'El guardián comprueba el fichero…',
    });
  });
});

describe('assetUrl', () => {
  const ticket: AssetResult<UploadTicket> = { ok: false, error: 'unknown' };
  const gateway = (answer: AssetResult<{ urls: Record<string, string>; expiresAt: string }>) =>
    ({
      requestUpload: async () => ticket,
      signUrls: async () => answer,
    }) as unknown as AssetGateway;

  test('is the address the server signed for the file', async () => {
    const asked: (readonly string[])[] = [];
    const assets = {
      signUrls: async (ids: readonly string[]) => {
        asked.push(ids);
        return { ok: true, value: { urls: { [ID]: 'https://r2.test/a' }, expiresAt: 'x' } };
      },
    } as unknown as AssetGateway;
    expect(await assetUrl(assets, ID)).toStrictEqual({ ok: true, url: 'https://r2.test/a' });
    expect(asked).toStrictEqual([[ID]]);
  });

  test('says why the server did not sign', async () => {
    const outcome = await assetUrl(gateway({ ok: false, error: 'network' }), ID);
    expect(outcome).toStrictEqual({ ok: false, message: assetErrorMessage('network') });
  });

  test('says the file is lost when the server left it out', async () => {
    const outcome = await assetUrl(gateway({ ok: true, value: { urls: {}, expiresAt: 'x' } }), ID);
    expect(outcome).toStrictEqual({ ok: false, message: assetErrorMessage('not_found') });
  });

  test('reads a file with the real handlers: its own, signed', async () => {
    const files = createFakeAssetGatewayStore();
    const row = files.store.seed({ id: ID, owner_id: 'ana' });
    const outcome = await assetUrl(files.as('ana'), row.id);
    expect(outcome).toStrictEqual({ ok: true, url: expect.stringContaining(`u/ana/${ID}.webp`) });
    expect(await assetUrl(files.as('luis'), row.id)).toStrictEqual({
      ok: false,
      message: assetErrorMessage('not_found'),
    });
  });
});
