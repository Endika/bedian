import { cleanup, fireEvent, screen, waitFor } from '@testing-library/preact';
import { afterEach, expect, test } from 'vitest';
import { DEMOS } from '../../../src/ui/dev/effectDemos';
import { effectsDevRoute } from '../../../src/ui/dev/effectsDevRoute';
import { routes } from '../../../src/ui/routes';
import { createFakeSound } from '../../fakes/fakeSound';
import { renderApp } from '../renderApp';

afterEach(cleanup);

test('is a page of its own, out of the navigation and the app routes', () => {
  expect(effectsDevRoute.path).toBe('/dev/efectos');
  expect(effectsDevRoute.inNav).toBe(false);
  expect(routes.some((candidate) => candidate.path.startsWith('/dev'))).toBe(false);
});

test('has a button for every effect', async () => {
  renderApp('/bedian/dev/efectos', { extraRoutes: [effectsDevRoute] });
  expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe('Efectos de combate');
  for (const { label } of DEMOS) expect(screen.getByRole('button', { name: label })).toBeTruthy();
});

test('plays the scene and the sound of the effect that is chosen', async () => {
  const sound = createFakeSound();
  renderApp('/bedian/dev/efectos', { extraRoutes: [effectsDevRoute], sound });
  fireEvent.click(await screen.findByRole('button', { name: 'Flecha (acierto)' }));
  await waitFor(() => expect(document.querySelector('.fx-scene')).not.toBeNull());
  await waitFor(() => expect(sound.played.map(({ cue }) => cue)).toContain('bow'));
});

test('plays every kind of scene', async () => {
  const sound = createFakeSound();
  renderApp('/bedian/dev/efectos', { extraRoutes: [effectsDevRoute], sound });
  await screen.findByRole('heading', { level: 1 });
  for (const label of [
    'Bola de fuego (área)',
    'Curación',
    'Escudo (salvación superada)',
    'Caída (0 PG)',
  ]) {
    fireEvent.click(screen.getByRole('button', { name: label }));
    await waitFor(() => expect(document.querySelector('.fx-scene')).not.toBeNull());
  }
});

test('plays the sounds of a d20 that settles', async () => {
  const sound = createFakeSound();
  renderApp('/bedian/dev/efectos', { extraRoutes: [effectsDevRoute], sound });
  fireEvent.click(await screen.findByRole('button', { name: 'd20: pifia (1)' }));
  await waitFor(() => expect(sound.played.map(({ cue }) => cue)).toContain('fumble'));
});

test('plays all of them in sequence and can be stopped', async () => {
  renderApp('/bedian/dev/efectos', { extraRoutes: [effectsDevRoute] });
  fireEvent.click(await screen.findByRole('button', { name: 'Repetir todos' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Parar' }));
  expect(screen.queryByRole('button', { name: 'Parar' })).toBeNull();
});
