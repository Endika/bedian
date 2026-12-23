import { act, cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createEffectSettings } from '../../../src/application/effects/effectSettings';
import type { Services } from '../../../src/application/services';
import { SHOWCASE } from '../../../src/application/showcase/scenes';
import {
  framesOf,
  LANDED_MS,
  type Scene,
  type ShowcaseFrame,
} from '../../../src/application/showcase/script';
import { createContentIllustrations } from '../../../src/infrastructure/assets/contentIllustrations';
import { FLAT_SETTLE_MS } from '../../../src/ui/dice/FlatDie';
import type { LoadRenderer } from '../../../src/ui/dice/useDieRenderer';
import { ServicesProvider } from '../../../src/ui/services/ServicesProvider';
import { Showcase } from '../../../src/ui/showcase/Showcase';
import { createFakeSound, type FakeSound } from '../../fakes/fakeSound';

const [crypt, cellar, gallery] = SHOWCASE as [Scene, Scene, Scene];
const lengthOf = (scene: Scene) => framesOf(scene).reduce((sum, { ms }) => sum + ms, 0);
/** The board of the tests has no WebGL, so the die is the flat one. */
const noRenderer = async () => {
  throw new Error('no WebGL');
};

let sound: FakeSound;
let observe: ((onScreen: boolean) => void) | null;

function prefersLessMotion(reduced: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('no-preference') ? !reduced : query.includes('reduce') && reduced,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

beforeEach(() => {
  vi.useFakeTimers();
  sound = createFakeSound();
  observe = null;
  prefersLessMotion(false);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  localStorage.clear();
});

function open(loadRenderer: LoadRenderer = noRenderer) {
  const services = {
    sound,
    illustrations: createContentIllustrations(),
    effectSettings: createEffectSettings(() => localStorage),
  } as unknown as Services;
  return render(
    <ServicesProvider services={services}>
      <Showcase loadRenderer={loadRenderer} />
    </ServicesProvider>,
  );
}

const pass = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms);
  });
const play = async (frames: readonly ShowcaseFrame[]) => {
  for (const { ms, roll } of frames) {
    if (roll) {
      await pass(0);
      await pass(FLAT_SETTLE_MS);
    }
    await pass(ms);
  }
};
const step = (scene: Scene) => play(framesOf(scene));
const bubble = () => document.querySelector('.speech-bubble')?.textContent;
const upTo = (scene: Scene, found: (frame: ShowcaseFrame) => boolean) => {
  const frames = framesOf(scene);
  return frames.slice(0, frames.findIndex(found));
};
const speaking = ({ voice }: ShowcaseFrame) => voice !== null;
const button = (name: string) => screen.getByRole('button', { name });
const pressed = (name: string) => button(name).getAttribute('aria-pressed');

const QUIET = 'Quietos. Ahí se mueve algo.';
const NOBODY = 'Por aquí no pasa nadie.';

test('plays the examples one after another, without end', async () => {
  open();
  await play(upTo(crypt, speaking));
  expect(bubble()).toBe(QUIET);
  cleanup();
  open();
  await step(crypt);
  expect(pressed('Conversación')).toBe('true');
  expect(pressed('Combate')).toBe('false');
  await play(upTo(cellar, speaking));
  expect(bubble()).toBe(NOBODY);
  cleanup();
  open();
  await step(crypt);
  await step(cellar);
  expect(pressed('Exploración')).toBe('true');
  await step(gallery);
  expect(pressed('Combate')).toBe('true');
});

test('stops where it is when paused and goes on from there', async () => {
  open();
  const drawn = (name: string) => button(name).querySelector('path')?.getAttribute('d');
  const pause = drawn('Pausar');
  fireEvent.click(button('Pausar'));
  expect(drawn('Reproducir')).not.toBe(pause);
  await pass(lengthOf(crypt));
  fireEvent.click(button('Reproducir'));
  expect(bubble()).toBeUndefined();
  await play(upTo(crypt, speaking));
  expect(bubble()).toBe(QUIET);
});

test('the scene that is chosen starts from its first moment', async () => {
  open();
  await play(upTo(crypt, speaking));
  fireEvent.click(button('Conversación'));
  expect(bubble()).toBeUndefined();
  await play(upTo(cellar, speaking));
  expect(bubble()).toBe(NOBODY);
});

test('for who asks for less motion it opens stopped, with somebody talking', async () => {
  prefersLessMotion(true);
  open();
  expect(bubble()).toBe('¡Aguanta, Brom! Curar heridas.');
  await pass(lengthOf(crypt));
  expect(bubble()).toBe('¡Aguanta, Brom! Curar heridas.');
  fireEvent.click(button('Conversación'));
  expect(bubble()).toBe('Nada. Un barril menos que contar.');
  fireEvent.click(button('Reproducir'));
  await pass(lengthOf(cellar));
  expect(bubble()).toBeUndefined();
});

test('stops while it is off the screen', async () => {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(notify: (entries: { isIntersecting: boolean }[]) => void) {
        observe = (isIntersecting) => notify([{ isIntersecting: true }, { isIntersecting }]);
      }
      observe() {}
      disconnect() {}
    },
  );
  open();
  await play(upTo(crypt, speaking));
  act(() => observe?.(false));
  await pass(lengthOf(crypt));
  expect(bubble()).toBe(QUIET);
  act(() => observe?.(true));
  await pass(lengthOf(crypt));
  expect(bubble()).not.toBe(QUIET);
});

test('stops while the page is hidden', async () => {
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
  open();
  await step(crypt);
  expect(bubble()).toBeUndefined();
  expect(pressed('Combate')).toBe('true');
  hidden.mockRestore();
});

test('says over the token what a character says, in its colour', async () => {
  open();
  fireEvent.click(button('Conversación'));
  await play(upTo(cellar, speaking));
  expect(document.querySelector('.speech-bubble')?.getAttribute('data-tint')).toBe('gm');
});

test('throws a die that lands on the face of the script, and only then says what it comes to', async () => {
  open();
  fireEvent.click(button('Conversación'));
  await play(upTo(cellar, ({ roll }) => roll !== null));
  await pass(0);
  const face = () => document.querySelector('.flat-die-value')?.textContent;
  const tag = () => document.querySelector('.showcase-tag')?.textContent;
  expect(face()).toBe('15');
  expect(tag()).toBeUndefined();
  await pass(FLAT_SETTLE_MS);
  expect(tag()).toBe('15 + 5 = 20 · Éxito');
  await pass(LANDED_MS);
  expect(tag()).toBeUndefined();
});

test('marks on the board what a character notices', async () => {
  open();
  fireEvent.click(button('Exploración'));
  expect(document.querySelector('.found-zone')).toBeNull();
  await play(upTo(gallery, speaking));
  expect(document.querySelector('.found-zone')?.getAttribute('data-kind')).toBe('trap');
});

test('says what a character notices without a roll, while it talks', async () => {
  open();
  const tag = () => document.querySelector('.showcase-tag')?.textContent;
  await play(upTo(crypt, speaking));
  expect(bubble()).toBe(QUIET);
  expect(tag()).toBe('Percepción pasiva 14 · Sin tirar');
  expect(document.querySelector('.flat-die-value')).toBeNull();
  await play(framesOf(crypt).filter(speaking).slice(0, 1));
  expect(tag()).toBeUndefined();
});

test('each roll waits for its own die to land', async () => {
  const isRoll = ({ roll }: ShowcaseFrame) => roll !== null;
  const tag = () => document.querySelector('.showcase-tag')?.textContent;
  open();
  const first = upTo(crypt, isRoll);
  const after = framesOf(crypt).slice(first.length + 1);
  await play(framesOf(crypt).slice(0, first.length + 1 + after.findIndex(isRoll)));
  await pass(0);
  expect(tag()).toBeUndefined();
  await pass(FLAT_SETTLE_MS);
  expect(tag()).toBe('15 + 5 = 20 · Impacta');

  cleanup();
  open(() => new Promise(() => {}));
  await play(first);
  await pass(lengthOf(crypt));
  expect(document.querySelector('.fx-scene')).toBeNull();
  expect(pressed('Combate')).toBe('true');
});

test('the critical of the fight says so by itself', async () => {
  open();
  await play(upTo(crypt, ({ roll }) => roll !== null));
  await pass(0);
  await pass(FLAT_SETTLE_MS);
  expect(document.querySelector('.die-flair-label')?.textContent).toBe('¡Crítico!');
  expect(document.querySelector('.showcase-tag')).toBeNull();
});

test('the map fills the width it is given', async () => {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(450);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(300);
  open();
  await pass(0);
  const plane = document.querySelector<HTMLElement>('.effect-plane');
  expect(plane?.style.fontSize).toBe('50px');
  expect(plane?.style.transform).toMatch(/^translate\(0px(, 0px)?\)$/);
  vi.restoreAllMocks();
});

test('is silent until the sound is asked for', async () => {
  open();
  const before = upTo(crypt, ({ fight }) => fight.length > 0);
  await play(before);
  await pass(300);
  expect(document.querySelector('.fx-scene')).not.toBeNull();
  expect(sound.played).toEqual([]);
  expect(sound.unlocks).toBe(0);

  const muted = button('Sonido').innerHTML;
  expect(button('Sonido').title).toBe('Activar el sonido');
  fireEvent.click(button('Sonido'));
  expect(button('Sonido').innerHTML).not.toBe(muted);
  expect(button('Sonido').title).toBe('Silenciar');
  expect(pressed('Sonido')).toBe('true');
  expect(sound.unlocks).toBeGreaterThan(0);
  fireEvent.click(button('Combate'));
  await play(before);
  await pass(300);
  expect(sound.played.map(({ cue }) => cue)).toContain('bow');

  fireEvent.click(button('Sonido'));
  expect(pressed('Sonido')).toBe('false');
});

test('a natural 20 is heard as the die lands, before its blow, and an ordinary roll is not', async () => {
  open();
  fireEvent.click(button('Sonido'));
  const rolls = framesOf(crypt).flatMap(({ roll }, index) => (roll ? [index] : []));
  const landing = async (index: number) => {
    fireEvent.click(button('Combate'));
    await play(framesOf(crypt).slice(0, index));
    await pass(0);
    const before = sound.played.length;
    await pass(FLAT_SETTLE_MS);
    return sound.played.slice(before).map(({ cue }) => cue);
  };
  expect(await landing(rolls[0] as number)).toEqual(['crit']);
  expect(await landing(rolls[1] as number)).toEqual([]);
});

test('shows beside the die the picture of the token that rolls', async () => {
  vi.stubGlobal(
    'Image',
    class {
      onload = () => {};
      #src = '';
      get src() {
        return this.#src;
      }
      set src(address: string) {
        this.#src = address;
        queueMicrotask(() => this.onload());
      }
    },
  );
  open(() => new Promise(() => {}));
  await play(upTo(crypt, ({ roll }) => roll !== null));
  await pass(0);
  expect(document.querySelector('.die-token img')?.getAttribute('src')).toBe(
    '/bedian/portraits/elfo-f-explorador.webp',
  );
});

test('gives a screen reader the whole scene as text, and none of what moves', () => {
  open();
  expect(document.querySelector('.showcase-moving')?.getAttribute('aria-hidden')).toBe('true');
  const script = document.querySelector('.visually-hidden')?.textContent ?? '';
  for (const { line } of crypt.beats) expect(script).toContain(line.text);
  expect(script).toContain('Naira dispara su arco: 20 natural. ¡Crítico! 17 de daño.');
  expect(script).toContain('Brom: Quietos. Ahí se mueve algo. Percepción pasiva 14 · Sin tirar.');
  expect(script).toContain('Máster: ');
});
