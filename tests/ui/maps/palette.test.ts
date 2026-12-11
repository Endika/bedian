import { afterEach, describe, expect, test, vi } from 'vitest';
import { isDark, readPalette } from '../../../src/ui/maps/palette';
import { PALETTE } from './fakeContext';

afterEach(() => vi.restoreAllMocks());

describe('readPalette', () => {
  test('reads every colour and leaves no probe behind', () => {
    const host = document.createElement('div');
    document.body.append(host);
    const palette = readPalette(host);
    expect(palette.paper).toBe('rgb(250, 243, 224)');
    expect(Object.keys(palette).sort()).toEqual(Object.keys(PALETTE).sort());
    expect(host.children).toHaveLength(0);
    host.remove();
  });

  test('uses what the browser resolves', () => {
    const host = document.createElement('div');
    document.body.append(host);
    vi.spyOn(window, 'getComputedStyle').mockReturnValue({
      color: 'rgb(1, 2, 3)',
    } as CSSStyleDeclaration);
    expect(readPalette(host).water).toBe('rgb(1, 2, 3)');
    host.remove();
  });

  test('asks for each colour as CSS on the probe', () => {
    const host = document.createElement('div');
    document.body.append(host);
    const asked: string[] = [];
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element) => {
      asked.push((element as HTMLElement).style.color);
      return { color: 'red' } as CSSStyleDeclaration;
    });
    readPalette(host);
    expect(asked.some((css) => css.includes('--color-text'))).toBe(true);
    host.remove();
  });
});

describe('isDark', () => {
  test('reads the brightness of an rgb colour against the middle', () => {
    expect(isDark('rgb(43, 46, 52)')).toBe(true);
    expect(isDark('rgb(236, 223, 190)')).toBe(false);
    expect(isDark('rgb(110, 110, 110)')).toBe(false);
    expect(isDark('rgb(109, 110, 110)')).toBe(true);
    expect(isDark('rgb(0 0 255)')).toBe(true);
    expect(isDark('rgb(0 255 0)')).toBe(false);
    expect(isDark('rgb(255 0 0)')).toBe(true);
  });

  test('a colour it cannot read counts as light', () => {
    expect(isDark('')).toBe(false);
    expect(isDark('rgb(10)')).toBe(false);
  });
});
