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

  test('has an address only for a stock portrait, the one the illustrations give', () => {
    const illustrations = { portrait: (name: string) => (name === 'elfo' ? '/elfo.webp' : null) };
    expect(stockAddress('stock:elfo', illustrations)).toBe('/elfo.webp');
    expect(stockAddress('stock:nobody', illustrations)).toBeNull();
    expect(stockAddress('elfo', illustrations)).toBeNull();
  });

  test('of a creature comes after its own portrait and before its icon', () => {
    expect(faceKey({ portraitAssetId: 'asset-1', defaultPortrait: 'creature:owlbear' })).toBe(
      'asset-1',
    );
    expect(faceKey({ portraitAssetId: null, defaultPortrait: 'creature:owlbear' })).toBe(
      'stock:creature:owlbear',
    );
  });
});
