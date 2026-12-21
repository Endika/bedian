import { describe, expect, test } from 'vitest';
import { faceKey, stockAddress } from '../../../src/application/assets/portraitFace';

describe('the face of a token', () => {
  test('is its own portrait when it has one, else its stock portrait, else none', () => {
    expect(faceKey({ portraitAssetId: 'asset-1', defaultPortrait: 'elfo-f-magico' })).toBe(
      'asset-1',
    );
    expect(faceKey({ portraitAssetId: null, defaultPortrait: 'elfo-f-magico' })).toBe(
      'stock:elfo-f-magico',
    );
    expect(faceKey({ portraitAssetId: null, defaultPortrait: null })).toBeNull();
    expect(faceKey({})).toBeNull();
  });

  test('has an address only for a stock portrait', () => {
    expect(stockAddress('stock:elfo-f-magico')).toBe('/bedian/portraits/elfo-f-magico.webp');
    expect(stockAddress('asset-1')).toBeNull();
  });
});
