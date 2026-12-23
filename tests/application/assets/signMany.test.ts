import { describe, expect, test } from 'vitest';
import type { AssetGateway } from '../../../src/application/assets/AssetGateway';
import { signMany } from '../../../src/application/assets/signMany';

const ids = (count: number) => Array.from({ length: count }, (_, at) => `id-${at}`);

function gateway(failing: readonly number[] = []) {
  const asked: (readonly string[])[] = [];
  const assets = {
    signUrls: async (batch: readonly string[]) => {
      asked.push(batch);
      if (failing.includes(asked.length)) return { ok: false, error: 'network' };
      return {
        ok: true,
        value: { urls: Object.fromEntries(batch.map((id) => [id, `u/${id}`])), expiresAt: '' },
      };
    },
  } as unknown as AssetGateway;
  return { assets, asked };
}

describe('signMany', () => {
  test('asks nothing for no files', async () => {
    const { assets, asked } = gateway();
    expect(await signMany(assets, [])).toStrictEqual({});
    expect(asked).toStrictEqual([]);
  });

  test('leaves out the files of a request that failed and keeps the rest', async () => {
    const { assets } = gateway([1]);
    const urls = await signMany(assets, ids(60));
    expect(Object.keys(urls)).toStrictEqual(ids(60).slice(50));
  });
});
