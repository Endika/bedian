import { act, cleanup, render } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { FogShade } from '../../../src/application/board/table/fogShade';
import type { Placed } from '../../../src/application/effects/effectPlan';
import { createEffectSettings } from '../../../src/application/effects/effectSettings';
import type { Signature } from '../../../src/application/gamelog/combatEvents';
import type { GameEvent } from '../../../src/application/gamelog/GameEvent';
import type { Services } from '../../../src/application/services';
import type { BoardFrame } from '../../../src/ui/board/BoardStage';
import { EffectLayer } from '../../../src/ui/board/EffectLayer';
import { ServicesProvider } from '../../../src/ui/services/ServicesProvider';
import { areaLine, attack, effect, goblin, orc, save } from '../../application/effects/lines';
import { createFakeSound, noStorage } from '../../fakes/fakeSound';

const token = (id: string, x: number, y: number, size = 1): Placed => ({ id, x, y, size });

const ARIA = token('aria', 1, 1);
const GOBLIN = token('goblin', 6, 1);

const frameOf = (over: Partial<BoardFrame> = {}): BoardFrame => ({
  view: { cellPx: 40, x: 10, y: 20 },
  tokens: [ARIA, GOBLIN],
  fog: null,
  whole: false,
  bounds: { width: 12, height: 8 },
  ...over,
});

type Props = {
  frame?: BoardFrame;
  fresh?: readonly GameEvent[];
  asGm?: boolean;
  held?: boolean;
  told?: (ids: readonly string[]) => void;
};

let sound = createFakeSound();
let settings = createEffectSettings(noStorage);

const layer = ({
  frame = frameOf(),
  fresh = [],
  asGm = false,
  held = false,
  told = () => {},
}: Props = {}) => (
  <ServicesProvider services={{ sound, effectSettings: settings } as unknown as Services}>
    <EffectLayer frame={frame} fresh={fresh} asGm={asGm} held={held} told={told} />
  </ServicesProvider>
);

const hit = (seq: number, rollId = `r${seq}`, amount = 6): GameEvent[] => [
  attack({ rollId, range: 'ranged', outcome: 'hit' }, { seq }),
  effect({ amount }, { seq: seq + 1 }),
];

const count = (container: Element, selector: string) => container.querySelectorAll(selector).length;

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

describe('the layer', () => {
  test('is hidden from a screen reader, the chat says it already, and takes no space of its own', () => {
    const { container } = render(layer());
    const root = container.querySelector('.effect-layer');
    expect(root?.getAttribute('aria-hidden')).toBe('true');
    expect(root?.textContent).toBe('');
  });

  test('is as big as a cell and sits where the map does', () => {
    const { container } = render(layer());
    const plane = container.querySelector('.effect-plane') as HTMLElement;
    expect(plane.style.fontSize).toBe('40px');
    expect(plane.style.transform).toBe('translate(10px, 20px)');
  });

  test('follows the map when it is moved or zoomed', () => {
    const view = render(layer());
    view.rerender(layer({ frame: frameOf({ view: { cellPx: 24, x: -5, y: 7 } }) }));
    const plane = view.container.querySelector('.effect-plane') as HTMLElement;
    expect(plane.style.fontSize).toBe('24px');
    expect(plane.style.transform).toBe('translate(-5px, 7px)');
  });
});

describe('what arrives while the board is on screen', () => {
  test('a shot flies and a hit lands with its number', () => {
    const view = render(layer());
    view.rerender(layer({ fresh: hit(10) }));
    const { container } = view;
    const shot = container.querySelector('.fx-shot') as HTMLElement;
    expect(shot.dataset.weapon).toBe('arrow');
    expect(shot.style.getPropertyValue('--x0')).toBe('1.50');
    expect(shot.style.getPropertyValue('--y0')).toBe('1.50');
    expect(shot.style.getPropertyValue('--x1')).toBe('6.50');
    expect(shot.style.getPropertyValue('--a')).toBe('0.0deg');
    expect(shot.style.getPropertyValue('--ms')).toBe('305ms');
    const impact = container.querySelector('.fx-impact') as HTMLElement;
    expect(impact.dataset.verdict).toBe('hit');
    expect(impact.style.getPropertyValue('--x')).toBe('6.50');
    expect(impact.style.getPropertyValue('--delay')).toBe('305ms');
    expect(impact.style.getPropertyValue('--ms')).toBe('300ms');
    expect(impact.style.getPropertyValue('--read')).toBe('800ms');
    expect(container.querySelector('.fx-number')?.textContent).toBe('−6');
    expect(container.querySelector('.fx-words')).toBeNull();
    expect(count(container, '.fx-spark')).toBe(6);
    expect(count(container, '.fx-flash')).toBe(1);
    expect(count(container, '.fx-cross')).toBe(0);
  });

  test('a scene is gone when it is over, and a little later', () => {
    const view = render(layer());
    view.rerender(layer({ fresh: hit(10) }));
    advance(305 + 800 + 149);
    expect(count(view.container, '.fx-scene')).toBe(1);
    advance(1);
    expect(count(view.container, '.fx-scene')).toBe(0);
  });

  test('what was there when the board came on screen is not played', () => {
    const { container } = render(layer({ fresh: hit(10) }));
    advance(1000);
    expect(count(container, '.fx-scene')).toBe(0);
  });

  test('what has been played is not played again', () => {
    const view = render(layer());
    const fresh = hit(10);
    view.rerender(layer({ fresh }));
    advance(2000);
    view.rerender(layer({ fresh: [...fresh] }));
    advance(1000);
    expect(count(view.container, '.fx-scene')).toBe(0);
  });

  test('only what is newer than the last played is played', () => {
    const view = render(layer());
    view.rerender(layer({ fresh: hit(10) }));
    advance(2000);
    view.rerender(layer({ fresh: [...hit(10), ...hit(20)] }));
    expect(count(view.container, '.fx-scene')).toBe(1);
  });

  test('lines that make no scene play nothing', () => {
    const view = render(layer());
    view.rerender(layer({ fresh: [effect({}, { seq: 3 })] }));
    expect(count(view.container, '.fx-scene')).toBe(0);
  });

  test('a miss goes on past its target, with a mark and a word, and no number', () => {
    const view = render(layer());
    view.rerender(
      layer({ fresh: [attack({ rollId: 'r-0', range: 'ranged', outcome: 'miss' }, { seq: 5 })] }),
    );
    const { container } = view;
    expect(container.querySelector('.fx-impact')?.getAttribute('data-verdict')).toBe('miss');
    expect(container.querySelector('.fx-words')?.textContent).toBe('Falla');
    expect(container.querySelector('.fx-number')).toBeNull();
    expect(count(container, '.fx-cross')).toBe(1);
    expect(count(container, '.fx-spark')).toBe(0);
    expect(count(container, '.fx-flash')).toBe(0);
  });

  test('a critical hit says so', () => {
    const view = render(layer());
    view.rerender(
      layer({
        fresh: [
          attack({ rollId: 'r1', outcome: 'crit' }, { seq: 5 }),
          effect({ amount: 12 }, { seq: 6 }),
        ],
      }),
    );
    expect(view.container.querySelector('.fx-words')?.textContent).toBe('¡Crítico!');
    expect(view.container.querySelector('.fx-number')?.textContent).toBe('−12');
  });

  test('a blow is drawn short of its target, with the weapon of its damage', () => {
    const near = frameOf({ tokens: [ARIA, token('goblin', 2, 1)] });
    const view = render(layer({ frame: near }));
    view.rerender(
      layer({
        frame: near,
        fresh: [
          attack(
            {
              rollId: 'r1',
              outcome: 'hit',
              damage: { rollId: 'd', spec: '1d6', total: 4, damageTypeId: 'bludgeoning' },
            },
            { seq: 5 },
          ),
        ],
      }),
    );
    const shot = view.container.querySelector('.fx-shot') as HTMLElement;
    expect(shot.dataset.weapon).toBe('bash');
    expect(shot.style.getPropertyValue('--x0')).toBe('2.30');
    expect(shot.style.getPropertyValue('--x1')).toBe('2.30');
    expect(shot.style.getPropertyValue('--ms')).toBe('200ms');
  });

  test('a creature that is only guessed at leaves a gesture, and no direction', () => {
    const view = render(layer());
    view.rerender(
      layer({ fresh: [attack({ rollId: 'r1', target: null, outcome: undefined }, { seq: 5 })] }),
    );
    const { container } = view;
    expect(count(container, '.fx-shot')).toBe(0);
    expect(count(container, '.fx-impact')).toBe(0);
    const gesture = container.querySelector('.fx-gesture') as HTMLElement;
    expect(gesture.style.getPropertyValue('--x')).toBe('1.50');
    expect(gesture.style.getPropertyValue('--ms')).toBe('300ms');
  });

  test('a blow that does not say how it went arrives and says nothing', () => {
    const view = render(layer());
    view.rerender(layer({ fresh: [attack({ rollId: 'r1', outcome: undefined }, { seq: 5 })] }));
    const { container } = view;
    expect(count(container, '.fx-shot')).toBe(1);
    const impact = container.querySelector('.fx-impact') as HTMLElement;
    expect(impact.hasAttribute('data-verdict')).toBe(false);
    expect(count(container, '.fx-ring')).toBe(1);
    expect(count(container, '.fx-spark')).toBe(0);
    expect(count(container, '.fx-cross')).toBe(0);
    expect(container.querySelector('.fx-label')?.textContent).toBe('');
  });

  test('every kind of weapon has its picture', () => {
    const cases = [
      ['ranged', 'piercing', 'arrow'],
      ['ranged', 'slashing', 'thrown'],
      ['ranged', 'fire', 'bolt'],
      ['melee', 'slashing', 'slash'],
      ['melee', 'piercing', 'thrust'],
      ['melee', 'bludgeoning', 'bash'],
    ] as const;
    for (const [range, damageTypeId, weapon] of cases) {
      const view = render(layer());
      view.rerender(
        layer({
          fresh: [
            attack(
              {
                rollId: 'r1',
                range,
                outcome: 'hit',
                damage: { rollId: 'd', spec: '1d6', total: 4, damageTypeId },
              },
              { seq: 5 },
            ),
          ],
        }),
      );
      expect(view.container.querySelector(`.fx-shot[data-weapon="${weapon}"] svg`)).not.toBeNull();
      cleanup();
    }
  });
});

describe('the lines that a viewer may not read', () => {
  test('a line of the game master gives nothing when looking as the party', () => {
    const view = render(layer());
    view.rerender(layer({ fresh: [attack({ rollId: 'g' }, { seq: 5, visibility: 'gm' })] }));
    expect(count(view.container, '.fx-scene')).toBe(0);
  });

  test('looking as the game master it is drawn', () => {
    const master = frameOf({ whole: true });
    const view = render(layer({ frame: master, asGm: true }));
    view.rerender(
      layer({
        frame: master,
        asGm: true,
        fresh: [attack({ rollId: 'g' }, { seq: 5, visibility: 'gm' })],
      }),
    );
    expect(count(view.container, '.fx-scene')).toBe(1);
  });

  test('a scene read looking as the master is not drawn once the board looks from the party', () => {
    const view = render(layer({ asGm: true }));
    view.rerender(
      layer({ asGm: true, fresh: [attack({ rollId: 'g' }, { seq: 5, visibility: 'gm' })] }),
    );
    expect(count(view.container, '.fx-scene')).toBe(0);
  });

  test('a creature that is no longer in view counts as not seen, at the moment the scene starts', () => {
    const view = render(layer());
    view.rerender(layer({ held: true, fresh: hit(10) }));
    view.rerender(layer({ held: true, frame: frameOf({ tokens: [ARIA] }), fresh: hit(10) }));
    view.rerender(layer({ held: false, frame: frameOf({ tokens: [ARIA] }), fresh: hit(10) }));
    expect(count(view.container, '.fx-impact')).toBe(0);
    expect(count(view.container, '.fx-gesture')).toBe(1);
  });

  describe('the page says no more than is drawn', () => {
    const noMore = (container: Element) => {
      const html = container.innerHTML;
      for (const secret of ['"aria"', 'Aria', 'goblin', 'Goblin', 'r10', 'roll-1', 'twin']) {
        expect(html).not.toContain(secret);
      }
    };

    test('with both in view', () => {
      const view = render(layer());
      view.rerender(layer({ fresh: hit(10) }));
      noMore(view.container);
    });

    test('with an attacker that is not in view: nothing of where it stands', () => {
      const frame = frameOf({ tokens: [token('goblin', 6, 1)] });
      const view = render(layer({ frame }));
      view.rerender(layer({ frame, fresh: hit(10) }));
      const { container } = view;
      noMore(container);
      expect(container.innerHTML).not.toContain('--x: 1.50');
      expect(count(container, '.fx-shot, .fx-gesture')).toBe(0);
      expect(count(container, '.fx-impact')).toBe(1);
    });

    test('with a target that is not in view: nothing of where it stands', () => {
      const frame = frameOf({ tokens: [ARIA] });
      const view = render(layer({ frame }));
      view.rerender(layer({ frame, fresh: hit(10) }));
      const { container } = view;
      noMore(container);
      expect(container.innerHTML).not.toContain('6.50');
      expect(count(container, '.fx-shot, .fx-impact, .fx-label')).toBe(0);
      expect(count(container, '.fx-gesture')).toBe(1);
    });

    test('with fog between them: no flight, and nothing of the line', () => {
      const fog: FogShade = {
        width: 12,
        height: 8,
        alpha: Uint8ClampedArray.from({ length: 96 }, (_, index) => (index === 12 + 3 ? 255 : 0)),
        memory: new Uint8Array(96),
      };
      const frame = frameOf({ fog });
      const view = render(layer({ frame }));
      view.rerender(layer({ frame, fresh: hit(10) }));
      const { container } = view;
      noMore(container);
      expect(count(container, '.fx-shot')).toBe(0);
      expect(count(container, '.fx-gesture')).toBe(1);
      expect(count(container, '.fx-impact')).toBe(1);
    });

    test('with a line that names creatures the board does not know', () => {
      const view = render(layer());
      view.rerender(
        layer({
          fresh: [attack({ rollId: 'x', who: orc, target: { ...orc, tokenId: 'o2' } }, { seq: 5 })],
        }),
      );
      expect(count(view.container, '.fx-scene')).toBe(0);
      expect(view.container.querySelector('.effect-plane')?.children).toHaveLength(0);
    });
  });
});

describe('scenes that follow each other', () => {
  const ids = (n: number) =>
    Array.from({ length: n }, (_, i) => hit(10 + i * 10, `x${i}`, i + 1)).flat();

  test('a scene waits for a die in the air, and goes when it has landed', () => {
    const view = render(layer({ held: true }));
    view.rerender(layer({ held: true, fresh: hit(10) }));
    advance(5000);
    expect(count(view.container, '.fx-scene')).toBe(0);
    view.rerender(layer({ held: false, fresh: hit(10) }));
    expect(count(view.container, '.fx-scene')).toBe(1);
  });

  test('a die that holds it back does not leave a timer running', () => {
    const view = render(layer({ held: true }));
    view.rerender(layer({ held: true, fresh: ids(2) }));
    expect(vi.getTimerCount()).toBe(0);
  });

  test('the second starts 340 ms after the first, and both are short', () => {
    const view = render(layer());
    view.rerender(layer({ fresh: ids(2) }));
    const { container } = view;
    expect(count(container, '.fx-scene')).toBe(1);
    expect(
      (container.querySelector('.fx-shot') as HTMLElement).style.getPropertyValue('--ms'),
    ).toBe('140ms');
    advance(339);
    expect(count(container, '.fx-scene')).toBe(1);
    advance(1);
    expect(count(container, '.fx-scene')).toBe(2);
  });

  test('the last of them is not short when nothing waits behind it', () => {
    const view = render(layer());
    view.rerender(layer({ fresh: ids(2) }));
    advance(340);
    const shots = view.container.querySelectorAll<HTMLElement>('.fx-shot');
    expect(shots[1]?.style.getPropertyValue('--ms')).toBe('305ms');
  });

  test('a lone scene is followed, 250 ms after its impact, by one that comes while it plays', () => {
    const view = render(layer());
    view.rerender(layer({ fresh: hit(10) }));
    view.rerender(layer({ fresh: [...hit(10), ...hit(30, 'late')] }));
    expect(count(view.container, '.fx-scene')).toBe(1);
    advance(554);
    expect(count(view.container, '.fx-scene')).toBe(1);
    advance(1);
    expect(count(view.container, '.fx-scene')).toBe(2);
  });

  test('of more than eight, the first ones are left to the chat', () => {
    const view = render(layer());
    view.rerender(layer({ fresh: ids(10) }));
    const played = new Set<string>();
    for (let elapsed = 0; elapsed < 10_000; elapsed += 10) {
      for (const number of view.container.querySelectorAll('.fx-number')) {
        played.add(number.textContent ?? '');
      }
      advance(10);
    }
    expect([...played].sort()).toEqual(['−10', '−3', '−4', '−5', '−6', '−7', '−8', '−9']);
    expect(count(view.container, '.fx-scene')).toBe(0);
  });

  test('eight that wait, with the one that plays, are nine of them, all told', () => {
    const view = render(layer());
    view.rerender(layer({ fresh: ids(1) }));
    view.rerender(layer({ fresh: ids(9) }));
    const played = new Set<string>();
    for (let elapsed = 0; elapsed < 12_000; elapsed += 10) {
      for (const number of view.container.querySelectorAll('.fx-number')) {
        played.add(number.textContent ?? '');
      }
      advance(10);
    }
    expect(played.size).toBe(9);
  });

  test('a scene that has nothing in view does not hold the next one back', () => {
    const view = render(layer());
    const strangers = [
      attack({ rollId: 'z', who: orc, target: { ...orc, tokenId: 'o2' } }, { seq: 4 }),
    ];
    view.rerender(layer({ fresh: [...strangers, ...hit(10)] }));
    expect(count(view.container, '.fx-scene')).toBe(1);
  });

  test('leaving the board stops the scenes that waited', () => {
    const view = render(layer());
    view.rerender(layer({ fresh: ids(3) }));
    view.unmount();
    advance(150);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('telling the chat', () => {
  const ids = (n: number) =>
    Array.from({ length: n }, (_, i) => hit(10 + i * 10, `x${i}`, i + 1)).flat();

  test('a scene tells the chat when its blow lands, and not before', () => {
    const told = vi.fn();
    const view = render(layer({ told }));
    view.rerender(layer({ fresh: hit(10), told }));
    advance(304);
    expect(told).not.toHaveBeenCalled();
    advance(1);
    expect(told).toHaveBeenCalledOnce();
    expect(told).toHaveBeenCalledWith(['r10']);
  });

  test('a scene that has nothing in view tells it at once, since it will not be played', () => {
    const told = vi.fn();
    const view = render(layer({ told }));
    const strangers = [
      attack({ rollId: 'z', who: orc, target: { ...orc, tokenId: 'o2' } }, { seq: 4 }),
    ];
    view.rerender(layer({ fresh: strangers, told }));
    expect(told).toHaveBeenCalledWith(['z']);
  });

  test('the scenes that do not fit among the eight that wait are told at once', () => {
    const told = vi.fn();
    const view = render(layer({ held: true, told }));
    view.rerender(layer({ held: true, fresh: ids(8), told }));
    expect(told).not.toHaveBeenCalled();
    view.rerender(layer({ held: true, fresh: ids(9), told }));
    expect(told).toHaveBeenCalledOnce();
    expect(told).toHaveBeenCalledWith(['x0']);
    const other = vi.fn();
    const more = render(layer({ told: other }));
    more.rerender(layer({ fresh: ids(10), told: other }));
    expect(other).toHaveBeenCalledWith(['x0', 'x1']);
  });

  test('a scene that waits tells nothing', () => {
    const told = vi.fn();
    const view = render(layer({ held: true, told }));
    view.rerender(layer({ held: true, fresh: ids(2), told }));
    advance(5000);
    expect(told).not.toHaveBeenCalled();
  });
});

describe('the calm version', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} })),
    );
  });

  test('draws the two ends with shapes of their own and the way between them', () => {
    const view = render(layer());
    view.rerender(layer({ fresh: hit(10) }));
    const { container } = view;
    expect(count(container, '.fx-shot, .fx-gesture, .fx-impact')).toBe(0);
    expect(count(container, '.fx-calm')).toBe(1);
    const line = container.querySelector('.fx-line') as HTMLElement;
    expect(line.style.getPropertyValue('--len')).toBe('5.00');
    expect(line.style.getPropertyValue('--a')).toBe('0.0deg');
    expect(count(container, '.fx-origin')).toBe(1);
    expect(count(container, '.fx-target')).toBe(1);
    expect(container.querySelector('.fx-result')?.getAttribute('data-verdict')).toBe('hit');
    expect(container.querySelector('.fx-number')?.textContent).toBe('−6');
    expect(
      (container.querySelector('.fx-calm') as HTMLElement).style.getPropertyValue('--ms'),
    ).toBe('900ms');
  });

  test('says a miss in words and with a cross', () => {
    const view = render(layer());
    view.rerender(layer({ fresh: [attack({ rollId: 'm', outcome: 'miss' }, { seq: 5 })] }));
    expect(view.container.querySelector('.fx-words')?.textContent).toBe('Falla');
    expect(count(view.container, '.fx-cross')).toBe(1);
    expect(count(view.container, '.fx-spark')).toBe(0);
  });

  test('a blow that does not say how it went has no verdict and says no word', () => {
    const view = render(layer());
    view.rerender(layer({ fresh: [attack({ outcome: undefined }, { seq: 5 })] }));
    expect(view.container.querySelector('.fx-result')?.hasAttribute('data-verdict')).toBe(false);
    expect(count(view.container, '.fx-words, .fx-cross')).toBe(0);
  });

  test('draws only what is in view', () => {
    const only = frameOf({ tokens: [ARIA] });
    const view = render(layer({ frame: only }));
    view.rerender(layer({ frame: only, fresh: hit(10) }));
    expect(count(view.container, '.fx-line, .fx-result')).toBe(0);
    expect(count(view.container, '.fx-origin')).toBe(1);
    const target = frameOf({ tokens: [GOBLIN] });
    const other = render(layer({ frame: target }));
    other.rerender(layer({ frame: target, fresh: hit(10) }));
    expect(count(other.container, '.fx-origin, .fx-line')).toBe(0);
    expect(count(other.container, '.fx-result')).toBe(1);
  });

  test('is gone after its 900 ms', () => {
    const view = render(layer());
    view.rerender(layer({ fresh: hit(10) }));
    advance(1049);
    expect(count(view.container, '.fx-scene')).toBe(1);
    advance(1);
    expect(count(view.container, '.fx-scene')).toBe(0);
  });
});

const ORC = token('orc', 6, 4);
const burn = (who: Signature | null, seq: number, amount = 6): GameEvent =>
  effect({ who, damageTypeId: 'fire', amount }, { seq });
const area = (): GameEvent[] => [burn(goblin, 10), burn(orc, 11, 4)];
const heard = () => sound.played.map(({ cue, gain, delayMs }) => [cue, gain, delayMs]);

describe('the type of damage on the board', () => {
  const fire = (seq: number, range: 'melee' | 'ranged' = 'ranged'): GameEvent[] => [
    attack(
      {
        rollId: `f${seq}`,
        range,
        outcome: 'hit',
        damage: { rollId: 'd', spec: '1d6', total: 6, damageTypeId: 'fire' },
      },
      { seq },
    ),
    effect({ amount: 6 }, { seq: seq + 1 }),
  ];

  test('tints the shot and the impact, and says the type in words', () => {
    const view = render(layer());
    view.rerender(layer({ fresh: fire(10) }));
    const { container } = view;
    expect(container.querySelector('.fx-scene')?.getAttribute('data-type')).toBe('fire');
    expect(container.querySelector('.fx-shot')?.getAttribute('data-type')).toBe('fire');
    expect(container.querySelector('.fx-impact')?.getAttribute('data-type')).toBe('fire');
    expect(container.querySelector('.fx-type')?.textContent).toBe('fuego');
    expect((container.querySelector('.fx-shot') as HTMLElement).dataset.weapon).toBe('bolt');
  });

  test('tints a blow of the calm version in the same way', () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} })),
    );
    const view = render(layer());
    view.rerender(layer({ fresh: fire(10, 'melee') }));
    expect(view.container.querySelector('.fx-result')?.getAttribute('data-type')).toBe('fire');
    expect(view.container.querySelector('.fx-type')?.textContent).toBe('fuego');
  });

  test('leaves a weapon as it was, with no colour and no word', () => {
    const view = render(layer());
    view.rerender(layer({ fresh: hit(10) }));
    expect(count(view.container, '[data-type], .fx-type')).toBe(0);
  });
});

describe('an area on the board', () => {
  const crowd = frameOf({ tokens: [ARIA, GOBLIN, ORC] });

  test('is a shot to the middle of the creatures, a blast there and a blow on each at once', () => {
    const view = render(layer({ frame: crowd }));
    view.rerender(layer({ frame: crowd, fresh: area() }));
    const { container } = view;
    const shot = container.querySelector('.fx-shot') as HTMLElement;
    expect(shot.dataset.weapon).toBe('bolt');
    expect(shot.style.getPropertyValue('--x1')).toBe('6.50');
    expect(shot.style.getPropertyValue('--y1')).toBe('3.00');
    const blast = container.querySelector('.fx-blast') as HTMLElement;
    expect(blast.style.getPropertyValue('--x')).toBe('6.50');
    expect(blast.style.getPropertyValue('--y')).toBe('3.00');
    expect(blast.style.getPropertyValue('--r')).toBe('2.25');
    expect(blast.style.getPropertyValue('--delay')).toBe('311ms');
    expect(container.querySelector('.fx-tag .fx-type')?.textContent).toBe('fuego');
    const impacts = [...container.querySelectorAll<HTMLElement>('.fx-impact')];
    expect(impacts.map((one) => one.style.getPropertyValue('--delay'))).toEqual(['311ms', '311ms']);
    expect(impacts.map((one) => one.querySelector('.fx-number')?.textContent)).toEqual([
      '−6',
      '−4',
    ]);
    expect(count(container, '.fx-impact .fx-type')).toBe(0);
    expect(count(container, '.fx-spark')).toBe(0);
    expect(container.querySelector('.fx-scene')?.getAttribute('data-type')).toBe('fire');
  });

  test('tells the chat when it lands, once for all of it', () => {
    const told = vi.fn();
    const view = render(layer({ frame: crowd, told }));
    view.rerender(layer({ frame: crowd, fresh: area(), told }));
    advance(310);
    expect(told).not.toHaveBeenCalled();
    advance(1);
    expect(told).toHaveBeenCalledOnce();
    expect(told).toHaveBeenCalledWith(['area:10']);
  });

  test('sounds as it leaves and as it burns', () => {
    const view = render(layer({ frame: crowd }));
    view.rerender(layer({ frame: crowd, fresh: area() }));
    expect(heard()).toStrictEqual([
      ['fire', 0.6, 311],
      ['magic', 0.6, 0],
    ]);
  });

  test('says nothing of a creature that is not in view: not where it stands, nor that it was there', () => {
    const three = [burn(goblin, 10), burn(orc, 11), burn({ tokenId: 'ogre', name: 'Ogro' }, 12)];
    const view = render(layer({ frame: crowd }));
    view.rerender(layer({ frame: crowd, fresh: three }));
    const { container } = view;
    expect(count(container, '.fx-impact')).toBe(2);
    expect(container.querySelector('.fx-blast')?.getAttribute('style')).toContain('--y: 3.00');
    expect(container.innerHTML).not.toContain('Ogro');
  });

  test('is not drawn for one creature that is seen and others that are not told', () => {
    const view = render(layer({ frame: crowd }));
    view.rerender(layer({ frame: crowd, fresh: [burn(goblin, 10), burn(null, 11)] }));
    expect(count(view.container, '.fx-scene')).toBe(0);
  });

  test('from a creature that is not in view has no shot and no gesture', () => {
    const away = frameOf({ tokens: [GOBLIN, ORC] });
    const view = render(layer({ frame: away }));
    view.rerender(layer({ frame: away, fresh: area() }));
    expect(count(view.container, '.fx-shot, .fx-gesture')).toBe(0);
    expect(count(view.container, '.fx-impact')).toBe(2);
    expect(heard()).toStrictEqual([['fire', 0.3, 0]]);
  });

  test('behind fog is a gesture of the caster, and the blow', () => {
    const fog: FogShade = {
      width: 12,
      height: 8,
      alpha: Uint8ClampedArray.from({ length: 96 }, (_, index) => (index === 12 * 2 + 3 ? 255 : 0)),
      memory: new Uint8Array(96),
    };
    const hidden = frameOf({ tokens: [ARIA, GOBLIN, ORC], fog });
    const view = render(layer({ frame: hidden }));
    view.rerender(layer({ frame: hidden, fresh: area() }));
    expect(count(view.container, '.fx-shot')).toBe(0);
    expect(count(view.container, '.fx-gesture')).toBe(1);
    expect(count(view.container, '.fx-impact')).toBe(2);
  });

  test('in the calm version is the way, a tint that does not grow, and a mark on each', () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} })),
    );
    const view = render(layer({ frame: crowd }));
    view.rerender(layer({ frame: crowd, fresh: area() }));
    const { container } = view;
    expect(count(container, '.fx-calm')).toBe(1);
    expect(count(container, '.fx-line, .fx-origin, .fx-blast')).toBe(3);
    expect(count(container, '.fx-result')).toBe(2);
    expect(count(container, '.fx-shot, .fx-impact')).toBe(0);
    expect(container.querySelector('.fx-calm')?.getAttribute('data-type')).toBe('fire');
    expect(container.querySelector('.fx-tag .fx-type')?.textContent).toBe('fuego');
    expect(
      [...container.querySelectorAll('.fx-result .fx-number')].map((one) => one.textContent),
    ).toEqual(['−6', '−4']);
  });

  test('of a type that has no colour has no word under it', () => {
    const view = render(layer({ frame: crowd }));
    view.rerender(
      layer({
        frame: crowd,
        fresh: [
          effect({ who: goblin, damageTypeId: 'slashing', amount: 3 }, { seq: 10 }),
          effect({ who: orc, damageTypeId: 'slashing', amount: 3 }, { seq: 11 }),
        ],
      }),
    );
    expect(count(view.container, '.fx-blast')).toBe(1);
    expect(count(view.container, '.fx-type, [data-type]')).toBe(0);
  });
});

describe('an area of a weapon in the calm version', () => {
  test('has no colour and no word either', () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} })),
    );
    const crowd = frameOf({ tokens: [ARIA, GOBLIN, ORC] });
    const view = render(layer({ frame: crowd }));
    view.rerender(
      layer({
        frame: crowd,
        fresh: [
          effect({ who: goblin, damageTypeId: 'slashing', amount: 3 }, { seq: 10 }),
          effect({ who: orc, damageTypeId: 'slashing', amount: 3 }, { seq: 11 }),
        ],
      }),
    );
    expect(count(view.container, '.fx-calm .fx-blast')).toBe(1);
    expect(count(view.container, '.fx-type, [data-type]')).toBe(0);
  });
});

describe('a heal, a shield and a fall on the board', () => {
  const heal = (seq = 10, amount?: number): GameEvent =>
    effect({ what: 'heal', who: goblin, amount, by: undefined }, { seq });
  const fall = (seq = 10): GameEvent => effect({ what: 'down', by: undefined }, { seq });
  const shield = (seq = 10): GameEvent => save({}, { seq });

  test('a heal lifts crosses from the creature with what it gained', () => {
    const view = render(layer());
    view.rerender(layer({ fresh: [heal(10, 5)] }));
    const { container } = view;
    const mend = container.querySelector('.fx-mend') as HTMLElement;
    expect(mend.style.getPropertyValue('--x')).toBe('6.50');
    expect(mend.style.getPropertyValue('--y')).toBe('1.50');
    expect(count(container, '.fx-plus')).toBe(5);
    expect(container.querySelector('.fx-number')?.textContent).toBe('+5');
    expect(heard()).toStrictEqual([['heal', 0.6, 0]]);
  });

  test('a heal that does not say how much has no number', () => {
    const view = render(layer());
    view.rerender(layer({ fresh: [heal()] }));
    expect(count(view.container, '.fx-mend, .fx-plus')).toBe(6);
    expect(count(view.container, '.fx-number')).toBe(0);
  });

  test('a saving throw that is passed raises a shield with the word', () => {
    const view = render(layer());
    view.rerender(layer({ fresh: [shield()] }));
    expect(count(view.container, '.fx-guard .fx-shield')).toBe(1);
    expect(view.container.querySelector('.fx-words')?.textContent).toBe('Supera');
    expect(heard()).toStrictEqual([['shield', 0.6, 0]]);
  });

  test('a fall darkens the creature, by the size it has, and closes a ring on it', () => {
    const big = frameOf({ tokens: [ARIA, token('goblin', 6, 1, 2)] });
    const view = render(layer({ frame: big }));
    view.rerender(layer({ frame: big, fresh: [fall()] }));
    const place = view.container.querySelector('.fx-fall') as HTMLElement;
    expect(place.style.getPropertyValue('--size')).toBe('2');
    expect(place.style.getPropertyValue('--x')).toBe('7.00');
    expect(count(view.container, '.fx-dark, .fx-closing')).toBe(2);
    expect(heard()).toStrictEqual([['fall', 0.6, 0]]);
  });

  test.each([
    ['a heal', heal(10, 5), '.fx-plus', 1],
    ['a shield', shield(), '.fx-shield', 1],
    ['a fall', fall(), '.fx-dark, .fx-closing', 2],
  ])('%s in the calm version keeps its shape, still, for 900 ms', (_, line, selector, shapes) => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} })),
    );
    const view = render(layer());
    view.rerender(layer({ fresh: [line] }));
    expect(count(view.container, '.fx-calm')).toBe(1);
    expect(count(view.container, selector)).toBe(shapes);
    expect(
      (view.container.querySelector('.fx-calm') as HTMLElement).style.getPropertyValue('--ms'),
    ).toBe('900ms');
  });

  test.each([
    ['a heal', heal(10, 5)],
    ['a shield', shield()],
    ['a fall', fall()],
  ])('%s tells the chat as it starts, and is gone when it is over', (_, line) => {
    const told = vi.fn();
    const view = render(layer({ told }));
    view.rerender(layer({ fresh: [line], told }));
    advance(1);
    expect(told).toHaveBeenCalledOnce();
    advance(800 + 148);
    expect(count(view.container, '.fx-scene')).toBe(1);
    advance(1);
    expect(count(view.container, '.fx-scene')).toBe(0);
  });

  test('of a creature that is not in view draws nothing and tells the chat at once', () => {
    const told = vi.fn();
    const away = frameOf({ tokens: [ARIA] });
    const view = render(layer({ frame: away, told }));
    view.rerender(layer({ frame: away, fresh: [heal(10, 5)], told }));
    expect(count(view.container, '.fx-scene')).toBe(0);
    expect(told).toHaveBeenCalledWith(['heal:10']);
    expect(sound.played).toStrictEqual([]);
  });

  test('the fall of an attack follows its blow, 250 ms after the impact, which is not hurried for it', () => {
    const view = render(layer());
    view.rerender(layer({ fresh: [...hit(10), effect({ what: 'down' }, { seq: 12 })] }));
    expect(count(view.container, '.fx-shot')).toBe(1);
    expect(
      (view.container.querySelector('.fx-shot') as HTMLElement).style.getPropertyValue('--ms'),
    ).toBe('305ms');
    advance(554);
    expect(count(view.container, '.fx-fall')).toBe(0);
    advance(1);
    expect(count(view.container, '.fx-fall')).toBe(1);
  });

  test('scenes that come together start no closer than 340 ms, so they never flash more than three times a second', () => {
    const view = render(layer());
    view.rerender(layer({ fresh: [heal(10, 5), fall(11), shield(12)] }));
    const drawn = () =>
      ['.fx-mend', '.fx-fall', '.fx-guard'].map((one) => count(view.container, one));
    expect(drawn()).toEqual([1, 0, 0]);
    advance(339);
    expect(drawn()).toEqual([1, 0, 0]);
    advance(1);
    expect(drawn()).toEqual([1, 1, 0]);
    advance(339);
    expect(drawn()).toEqual([0, 1, 0]);
    advance(1);
    expect(drawn()).toEqual([0, 1, 1]);
  });
});

describe('an area with its cells on the board', () => {
  const crowd = frameOf({ tokens: [ARIA, GOBLIN, ORC] });
  const told = (over: Parameters<typeof areaLine>[0] = {}): GameEvent[] => [
    areaLine(over, { seq: 10 }),
    burn(goblin, 11),
    burn(orc, 12, 4),
  ];

  test('is one shape over its cells, with the type of damage written in a place of its own', () => {
    const view = render(layer({ frame: crowd }));
    view.rerender(layer({ frame: crowd, fresh: told() }));
    const { container } = view;
    expect(count(container, '.fx-blast, .fx-disc')).toBe(0);
    const ground = container.querySelector('.fx-ground') as SVGElement;
    expect(ground.getAttribute('viewBox')).toBe('6 1 1 2');
    expect(ground.querySelector('path')?.getAttribute('d')).toBe('M6 1h1v1h-1zM6 2h1v1h-1z');
    expect(ground.style.getPropertyValue('--x')).toBe('6.00');
    expect(ground.style.getPropertyValue('--y')).toBe('1.00');
    expect(ground.style.getPropertyValue('--cols')).toBe('1');
    expect(ground.style.getPropertyValue('--rows')).toBe('2');
    expect(ground.style.getPropertyValue('--delay')).toBe('306ms');
    expect(container.querySelector('.fx-scene')?.getAttribute('data-type')).toBe('fire');
    const tag = container.querySelector('.fx-tag') as HTMLElement;
    expect(tag.querySelector('.fx-type')?.textContent).toBe('fuego');
    expect(tag.hasAttribute('data-above')).toBe(false);
    expect(tag.style.getPropertyValue('--w')).toBe('12');
    expect(tag.style.getPropertyValue('--n')).toBe('5');
    expect(tag.style.getPropertyValue('--x')).toBe('6.50');
    expect(tag.style.getPropertyValue('--y')).toBe('5.25');
    expect(count(container, '.fx-impact')).toBe(2);
  });

  test('has its word above when the map ends too close below it', () => {
    const low = frameOf({ tokens: [ARIA, GOBLIN, ORC], bounds: { width: 12, height: 5 } });
    const view = render(layer({ frame: low }));
    view.rerender(layer({ frame: low, fresh: told() }));
    const tag = view.container.querySelector('.fx-tag') as HTMLElement;
    expect(tag.hasAttribute('data-above')).toBe(true);
    expect(tag.style.getPropertyValue('--y')).toBe('1.00');
  });

  test('of a weapon has no word', () => {
    const view = render(layer({ frame: crowd }));
    view.rerender(layer({ frame: crowd, fresh: told({ damageTypeId: 'slashing' }) }));
    expect(count(view.container, '.fx-ground')).toBe(1);
    expect(count(view.container, '.fx-tag, .fx-type')).toBe(0);
  });

  test('in the calm version is tinted and still, with the word beyond the marks', () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} })),
    );
    const view = render(layer({ frame: crowd }));
    view.rerender(layer({ frame: crowd, fresh: told() }));
    const { container } = view;
    expect(count(container, '.fx-calm .fx-ground')).toBe(1);
    expect(count(container, '.fx-calm .fx-tag .fx-type')).toBe(1);
    expect(count(container, '.fx-result')).toBe(2);
  });
});
