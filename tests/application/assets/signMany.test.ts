import { describe, expect, test } from 'vitest';
import type { AssetGateway } from '../../../src/application/assets/AssetGateway';
import { SIGN_BATCH, signMany } from '../../../src/application/assets/signMany';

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

  test('asks once for as many files as the server signs at a time', async () => {
    const { assets, asked } = gateway();
    expect(SIGN_BATCH).toBe(50);
    const urls = await signMany(assets, ids(50));
    expect(asked).toHaveLength(1);
    expect(asked[0]).toHaveLength(50);
    expect(Object.keys(urls)).toHaveLength(50);
  });

  test('asks in more requests when there are more, none dropped', async () => {
    const { assets, asked } = gateway();
    const urls = await signMany(assets, ids(101));
    expect(asked.map((batch) => batch.length)).toStrictEqual([50, 50, 1]);
    expect(asked[2]).toStrictEqual(['id-100']);
    expect(Object.keys(urls)).toHaveLength(101);
    expect(urls['id-100']).toBe('u/id-100');
  });

  test('leaves out the files of a request that failed and keeps the rest', async () => {
    const { assets } = gateway([1]);
    const urls = await signMany(assets, ids(60));
    expect(Object.keys(urls)).toStrictEqual(ids(60).slice(50));
  });
});
