import { act, cleanup, render } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { Placed } from '../../../src/application/effects/effectPlan';
import { createEffectSettings } from '../../../src/application/effects/effectSettings';
import type { GameEvent } from '../../../src/application/gamelog/GameEvent';
import type { Services } from '../../../src/application/services';
import type { BoardFrame } from '../../../src/ui/board/BoardStage';
import { EffectLayer } from '../../../src/ui/board/EffectLayer';
import { ServicesProvider } from '../../../src/ui/services/ServicesProvider';
import { attack, effect } from '../../application/effects/lines';
import { createFakeSound, noStorage } from '../../fakes/fakeSound';

const token = (id: string, x: number, y: number): Placed => ({ id, x, y, size: 1 });
const ARIA = token('aria', 1, 1);
const GOBLIN = token('goblin', 6, 1);

const frameOf = (tokens: readonly Placed[] = [ARIA, GOBLIN]): BoardFrame => ({
  view: { cellPx: 40, x: 0, y: 0 },
  tokens,
  fog: null,
  whole: false,
  bounds: { width: 12, height: 8 },
});

let sound = createFakeSound();
let settings = createEffectSettings(noStorage);

const layer = (fresh: readonly GameEvent[] = [], frame = frameOf()) => (
  <ServicesProvider services={{ sound, effectSettings: settings } as unknown as Services}>
    <EffectLayer frame={frame} fresh={fresh} asGm={false} held={false} told={() => {}} />
  </ServicesProvider>
);

const arrow = (seq: number, outcome: 'hit' | 'miss' | 'crit' = 'hit'): GameEvent[] => [
  attack({ rollId: `r${seq}`, range: 'ranged', outcome }, { seq }),
  effect({ amount: 6 }, { seq: seq + 1 }),
];

const heard = () => sound.played.map(({ cue, gain, delayMs }) => [cue, gain, delayMs]);

const advance = (ms: number) => {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
};

beforeEach(() => {
  sound = createFakeSound();
  settings = createEffectSettings(noStorage);
  vi.useFakeTimers();
  vi.stubGlobal('matchMedia', undefined);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('the sounds of a scene', () => {
  test('a shot sounds as it leaves and a blow as it lands, with the volume of the person', () => {
    const view = render(layer());
    view.rerender(layer(arrow(10)));
    expect(heard()).toStrictEqual([
      ['bow', 0.6, 0],
      ['blow', 0.6, 305],
    ]);
  });

  test('each scene sounds once, however often the board is drawn again', () => {
    const view = render(layer());
    view.rerender(layer(arrow(10)));
    view.rerender(layer(arrow(10)));
    advance(2000);
    expect(sound.played).toHaveLength(2);
  });

  test('nothing sounds for what was there when the board came on screen', () => {
    render(layer(arrow(10)));
    advance(2000);
    expect(sound.played).toStrictEqual([]);
  });

  test('nothing sounds for lines that make no scene, or for a fight out of view', () => {
    const view = render(layer());
    view.rerender(layer([effect({}, { seq: 3 })]));
    expect(sound.played).toStrictEqual([]);
    const away = frameOf([token('somebody', 3, 3)]);
    const other = render(layer([], away));
    other.rerender(layer(arrow(10), away));
    expect(sound.played).toStrictEqual([]);
  });

  test('the sound waits until the scene is on the screen', () => {
    const view = render(layer());
    const states: number[] = [];
    const watch = new MutationObserver(() => states.push(sound.played.length));
    watch.observe(view.container, { childList: true, subtree: true });
    view.rerender(layer(arrow(10)));
    expect(view.container.querySelector('.fx-scene')).not.toBeNull();
    expect(sound.played).toHaveLength(2);
    expect(states.every((count) => count === 0)).toBe(true);
    watch.disconnect();
  });

  test('a miss and a critical hit have their own sounds', () => {
    const view = render(layer());
    view.rerender(layer(arrow(10, 'miss')));
    advance(2000);
    view.rerender(layer([...arrow(10, 'miss'), ...arrow(20, 'crit')]));
    expect(sound.played.map(({ cue }) => cue)).toStrictEqual(['bow', 'miss', 'bow', 'crit']);
  });

  test('muted, nothing sounds, and the fight is still drawn', () => {
    settings.update({ muted: true });
    const view = render(layer());
    view.rerender(layer(arrow(10)));
    expect(sound.played).toStrictEqual([]);
    expect(view.container.querySelector('.fx-scene')).not.toBeNull();
  });

  test('the volume of the person is the loudest it gets', () => {
    settings.update({ volume: 0.25 });
    const view = render(layer());
    view.rerender(layer(arrow(10)));
    expect(sound.played.map(({ gain }) => gain)).toStrictEqual([0.25, 0.25]);
  });

  test('a change made while the board is open is heard at once', () => {
    const view = render(layer());
    act(() => settings.update({ volume: 0.1 }));
    view.rerender(layer(arrow(10)));
    expect(sound.played[0]?.gain).toBe(0.1);
  });

  test('half as loud when only one end is in view, and the same in the other', () => {
    const attackerOnly = frameOf([ARIA]);
    const first = render(layer([], attackerOnly));
    first.rerender(layer(arrow(10), attackerOnly));
    expect(heard()).toStrictEqual([['bow', 0.3, 0]]);
    cleanup();
    sound = createFakeSound();
    const targetOnly = frameOf([GOBLIN]);
    const second = render(layer([], targetOnly));
    second.rerender(layer(arrow(10), targetOnly));
    expect(heard()).toStrictEqual([['blow', 0.3, 0]]);
  });

  test('a scene that waits behind another sounds lower, and without its launch', () => {
    const view = render(layer());
    view.rerender(layer([...arrow(10), ...arrow(20)]));
    advance(2000);
    expect(heard()).toStrictEqual([
      ['blow', 0.36, 140],
      ['bow', 0.6, 0],
      ['blow', 0.6, 305],
    ]);
  });

  test('the calm version of the person makes only the sound of the result, at once', () => {
    settings.update({ calm: true });
    const view = render(layer());
    view.rerender(layer(arrow(10)));
    expect(heard()).toStrictEqual([['blow', 0.6, 0]]);
    expect(view.container.querySelector('.fx-calm')).not.toBeNull();
  });

  test('the calm version that the system asks for does the same', () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} })),
    );
    const view = render(layer());
    view.rerender(layer(arrow(10)));
    expect(heard()).toStrictEqual([['blow', 0.6, 0]]);
  });
});

describe('waking the audio', () => {
  const gesture = (type: string) => {
    act(() => {
      window.dispatchEvent(new Event(type));
    });
  };

  test.each(['pointerup', 'keydown', 'click'])('a %s of the person wakes it', (type) => {
    render(layer());
    expect(sound.unlocks).toBe(0);
    gesture(type);
    expect(sound.unlocks).toBe(1);
    gesture(type);
    expect(sound.unlocks).toBe(2);
  });

  test('other events do not', () => {
    render(layer());
    gesture('pointermove');
    expect(sound.unlocks).toBe(0);
  });

  test('leaving the board stops listening', () => {
    const view = render(layer());
    act(() => view.unmount());
    gesture('pointerup');
    gesture('keydown');
    gesture('click');
    expect(sound.unlocks).toBe(0);
  });
});
