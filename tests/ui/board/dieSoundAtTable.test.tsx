import { cleanup, fireEvent, screen } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { type Call, recordingContext } from '../maps/fakeContext';
import { fightWorld, later } from './fightWorld';

class FakeImage {
  naturalWidth = 1000;
  naturalHeight = 800;
  onload: (() => void) | null = null;
  set src(_: string) {
    queueMicrotask(() => this.onload?.());
  }
}

vi.setConfig({ testTimeout: 30_000 });

beforeEach(() => {
  localStorage.clear();
  const ctx: Call = recordingContext() as never;
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.stubGlobal('Image', FakeImage);
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} })),
  );
  vi.spyOn(HTMLElement.prototype, 'setPointerCapture').mockImplementation(() => {});
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => ctx as never);
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(800);
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(600);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** The cues heard from the die alone: the calm scene has its own result sound, and only the die is looked at here. */
const heard = (t: Awaited<ReturnType<typeof fightWorld>>) => t.sound.played.map(({ cue }) => cue);

async function attackWith(face: number, spec = '1d20') {
  const t = await fightWorld('player', face);
  await t.open();
  await t.begin();
  const made = await t.roll(spec);
  await t.tell('rolls');
  await t.attack({ rollId: made.id, natural: t.natural(made), outcome: 'miss' });
  await t.tell('events');
  await later(900);
  return t;
}

describe('a die that lands', () => {
  test('a natural 1 of an attack is heard', async () => {
    const t = await attackWith(1);
    expect(heard(t)).toContain('fumble');
  });

  test('a natural 20 of an attack is left to the critical blow of its scene', async () => {
    const t = await attackWith(20);
    expect(heard(t)).not.toContain('crit');
    expect(heard(t)).not.toContain('fumble');
  });

  test('an ordinary number makes no sound', async () => {
    const t = await attackWith(11);
    expect(heard(t)).not.toContain('crit');
    expect(heard(t)).not.toContain('fumble');
  });

  test('the kept die of an advantage is the one that counts', async () => {
    const t = await attackWith(1, '2d20kh1');
    expect(heard(t)).toContain('fumble');
  });

  test('a natural 20 of any other roll is heard, and so is the own roll of the person', async () => {
    const t = await fightWorld('player', 20);
    await t.open();
    await t.roll();
    await t.tell('rolls');
    await later(1500);
    expect(heard(t)).toEqual(['crit']);
  });

  test('the own roll of the person is heard too', async () => {
    const own = await fightWorld('gm', 20);
    await own.open();
    fireEvent.click(await screen.findByRole('button', { name: 'Tirar un d20' }));
    await later(300);
    await later(3000);
    expect(heard(own)).toContain('crit');
  });

  test('nothing is heard when the person has muted the sound', async () => {
    localStorage.setItem('bedian.effects.v1', JSON.stringify({ muted: true }));
    const t = await fightWorld('player', 20);
    await t.open();
    await t.roll();
    await t.tell('rolls');
    await later(1500);
    expect(heard(t)).toEqual([]);
  });
});
