import { afterEach, describe, expect, test, vi } from 'vitest';
import { readPalette } from '../../../src/ui/maps/palette';

afterEach(() => vi.restoreAllMocks());

describe('readPalette', () => {
  test('reads every colour and leaves no probe behind', () => {
    const host = document.createElement('div');
    document.body.append(host);
    const palette = readPalette(host);
    expect(palette.paper).toBe('rgb(0, 0, 0)');
    expect(Object.keys(palette).sort()).toEqual([
      'accent',
      'difficult',
      'grid',
      'impassable',
      'ink',
      'paper',
      'sideAmbient',
      'sideFoe',
      'sideNeutral',
      'sideParty',
      'water',
      'zoneArea',
      'zoneSecret',
      'zoneTrap',
      'zoneTrigger',
    ]);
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
