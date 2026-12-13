import { cleanup, screen, waitFor } from '@testing-library/preact';
import { afterEach, expect, test } from 'vitest';
import { BRIDGE_TOKEN_PATH } from '../../../src/infrastructure/ai/bridgeProtocol';
import { aiDevRoute } from '../../../src/ui/dev/aiDevRoute';
import { routes } from '../../../src/ui/routes';
import { renderApp } from '../renderApp';

afterEach(cleanup);

const route = aiDevRoute({
  url: 'http://127.0.0.1:9999',
  fetch: async (input) => (input === BRIDGE_TOKEN_PATH ? new Response('t') : Response.json([])),
});

test('is a page of its own, out of the navigation', () => {
  expect(route.path).toBe('/dev/ia');
  expect(route.title).toBe('Llamadas a la IA');
  expect(route.inNav).toBe(false);
});

test('is not one of the app routes', () => {
  expect(routes.some((candidate) => candidate.path.startsWith('/dev'))).toBe(false);
});

test('shows the panel when the app is given it', async () => {
  renderApp('/bedian/dev/ia', { extraRoutes: [route] });
  expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe('Llamadas a la IA');
  await waitFor(() => expect(document.title).toBe('Llamadas a la IA · Bedian'));
  expect(await screen.findByText('Todavía no hay llamadas.')).toBeTruthy();
});

test('is not found when the app is not given it', async () => {
  renderApp('/bedian/dev/ia');
  expect((await screen.findByRole('heading', { level: 1 })).textContent).not.toBe(
    'Llamadas a la IA',
  );
});
