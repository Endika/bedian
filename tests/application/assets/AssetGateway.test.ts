import { describe, expect, test } from 'vitest';
import { createFakeAssetGatewayStore } from '../../fakes/fakeAssetGateway';
import { describeAssetGateway } from './AssetGateway.contract';

describeAssetGateway('the in-memory fake', () => {
  const store = createFakeAssetGatewayStore();
  return { as: store.as, upload: store.upload };
});

describe('the in-memory fake', () => {
  test('says unknown when the store could not keep the file', async () => {
    const store = createFakeAssetGatewayStore();
    store.store.failNextInsert = { ok: false, error: 'unavailable' };
    expect(
      await store.as('ana').requestUpload({
        kind: 'image',
        type: 'image/webp',
        bytes: 5,
        width: 1,
        height: 1,
      }),
    ).toStrictEqual({ ok: false, error: 'unknown' });
  });

  test('turns a body the server cannot read into invalid_request', async () => {
    const store = createFakeAssetGatewayStore();
    expect(await store.as('ana').confirmUpload('not-an-id')).toStrictEqual({
      ok: false,
      error: 'invalid_request',
    });
    expect(await store.as('ana').signUrls([])).toStrictEqual({
      ok: false,
      error: 'invalid_request',
    });
  });
});
