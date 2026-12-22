import { act, cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createEffectSettings } from '../../../src/application/effects/effectSettings';
import type { Services } from '../../../src/application/services';
import { SHOWCASE } from '../../../src/application/showcase/scenes';
import { framesOf, type Scene } from '../../../src/application/showcase/script';
import { ServicesProvider } from '../../../src/ui/services/ServicesProvider';
import { Showcase } from '../../../src/ui/showcase/Showcase';
import { createFakeSound, type FakeSound } from '../../fakes/fakeSound';

const [crypt, cellar] = SHOWCASE as [Scene, Scene];
const lengthOf = (scene: Scene) => framesOf(scene).reduce((sum, { ms }) => sum + ms, 0);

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

function open() {
  const services = {
    sound,
    effectSettings: createEffectSettings(() => localStorage),
  } as unknown as Services;
  return render(
    <ServicesProvider services={services}>
      <Showcase />
    </ServicesProvider>,
  );
}

const pass = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms);
  });
const step = async (scene: Scene) => {
  for (const { ms } of framesOf(scene)) await pass(ms);
};
const shown = () => document.querySelector('.showcase-lines')?.textContent ?? '';
const button = (name: string) => screen.getByRole('button', { name });
const pressed = (name: string) => button(name).getAttribute('aria-pressed');

test('plays the examples one after another, without end', async () => {
  open();
  expect(shown()).toContain('La puerta de la cripta');
  expect(shown()).not.toContain('Cede');
  await step(crypt);
  expect(shown()).toContain('Un guardia cruza la lanza');
  expect(pressed('Conversación')).toBe('true');
  expect(pressed('Combate')).toBe('false');
  await step(cellar);
  expect(shown()).toContain('La puerta de la cripta');
});

test('stops where it is when paused and goes on from there', async () => {
  open();
  const [first] = framesOf(crypt);
  fireEvent.click(button('Pausar'));
  await pass(lengthOf(crypt));
  expect(shown()).not.toContain('Cede');
  fireEvent.click(button('Reproducir'));
  await pass(first?.ms ?? 0);
  expect(shown()).toContain('Cede');
});

test('the scene that is chosen starts from its first moment', async () => {
  open();
  fireEvent.click(button('Conversación'));
  expect(shown()).toContain('Un guardia cruza la lanza');
  expect(shown()).not.toContain('Por aquí no pasa nadie');
});

test('for who asks for less motion it opens stopped, with everything said', async () => {
  prefersLessMotion(true);
  open();
  expect(shown()).toContain('¿Qué hacéis?');
  await pass(lengthOf(crypt));
  expect(shown()).toContain('¿Qué hacéis?');
  fireEvent.click(button('Conversación'));
  expect(shown()).toContain('¿Lo abres?');
  fireEvent.click(button('Reproducir'));
  await pass(framesOf(cellar).at(-1)?.ms ?? 0);
  expect(shown()).toContain('La puerta de la cripta');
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
  await pass(0);
  act(() => observe?.(false));
  await pass(lengthOf(crypt));
  expect(shown()).not.toContain('Cede');
  act(() => observe?.(true));
  await pass(framesOf(crypt)[0]?.ms ?? 0);
  expect(shown()).toContain('Cede');
});

test('stops while the page is hidden', async () => {
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
  open();
  await pass(lengthOf(crypt));
  expect(shown()).not.toContain('Cede');
  hidden.mockRestore();
});

test('says over the token what a character says, in its colour', async () => {
  open();
  fireEvent.click(button('Conversación'));
  const bubble = () => document.querySelector('.speech-bubble');
  expect(bubble()).toBeNull();
  await pass(framesOf(cellar)[0]?.ms ?? 0);
  expect(bubble()?.textContent).toBe('Por aquí no pasa nadie.');
  expect(bubble()?.getAttribute('data-tint')).toBe('gm');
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
  const blow = framesOf(crypt).findIndex(({ fight }) => fight.length > 0);
  const before = framesOf(crypt).slice(0, blow);
  for (const { ms } of before) await pass(ms);
  await pass(300);
  expect(document.querySelector('.fx-scene')).not.toBeNull();
  expect(sound.played).toEqual([]);
  expect(sound.unlocks).toBe(0);

  fireEvent.click(button('Sonido'));
  expect(pressed('Sonido')).toBe('true');
  expect(sound.unlocks).toBeGreaterThan(0);
  fireEvent.click(button('Combate'));
  for (const { ms } of before) await pass(ms);
  await pass(300);
  expect(sound.played.map(({ cue }) => cue)).toContain('bow');

  fireEvent.click(button('Sonido'));
  expect(pressed('Sonido')).toBe('false');
});

test('gives a screen reader the whole scene as text, and none of what moves', () => {
  open();
  expect(document.querySelector('.showcase-moving')?.getAttribute('aria-hidden')).toBe('true');
  const script = document.querySelector('.visually-hidden')?.textContent ?? '';
  for (const { line } of crypt.beats) expect(script).toContain(line.text);
  expect(script).toContain('Naira dispara su arco: 20 natural. ¡Crítico! 17 de daño.');
  expect(script).toContain('BromQuietos.');
  expect(script).toContain('Máster');
});
