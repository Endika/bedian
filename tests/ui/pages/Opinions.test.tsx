import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, expect, test } from 'vitest';
import { encodeFog } from '../../../src/application/board/fogCodec';
import { packMap } from '../../../src/application/board/mapCodec';
import type { Opinion } from '../../../src/application/feedback/FeedbackGateway';
import { emptyFog } from '../../../src/domain/board/fog/FogMemory';
import { openMap } from '../../domain/board/moveFixtures';
import { createFakeAuth } from '../../fakes/fakeAuth';
import { createFakeFeedback } from '../../fakes/fakeFeedback';
import { renderApp } from '../renderApp';

afterEach(cleanup);

const signedIn = async () => {
  const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
  await auth.signIn('ana@example.com', 'secret123');
  return auth;
};
const at = '2026-12-29T10:00:00Z';
const bug: Opinion = {
  id: 'f1',
  kind: 'bug',
  message: 'La puerta no abre.',
  createdAt: at,
  settled: false,
  moment: {
    path: '/bedian/mesa',
    version: '1.2.3',
    browser: 'Firefox',
    at,
    screen: { width: 390, height: 844 },
    calls: [{ at, what: '/gm', action: 'advance', status: 502, ms: 9, error: 'timeout' }],
    errors: [{ at, text: 'TypeError: x' }],
  },
};
const praise: Opinion = { ...bug, id: 'f2', kind: 'praise', message: 'Los dados.', moment: null };

const open = async (feedback = createFakeFeedback({ reader: true, opinions: [bug, praise] })) => {
  renderApp('/bedian/opiniones', { auth: await signedIn(), feedback });
  return feedback;
};

test('shows a reader each message with the moment behind it', async () => {
  await open();
  await screen.findByText('La puerta no abre.');
  const [first, second] = document.querySelectorAll<HTMLElement>('.opinion');
  expect(within(second as HTMLElement).getByText(/Prefirió no enviar/)).toBeTruthy();
  fireEvent.click(within(first as HTMLElement).getByRole('button', { name: 'Ver el momento' }));
  expect(first?.textContent).toContain('1.2.3');
  expect(first?.textContent).toContain('/gm advance · 502 · 9 ms timeout');
  expect(first?.textContent).toContain('TypeError: x');
});

test.each([
  ['party', 'visto como el grupo'],
  ['gm', 'visto como el máster'],
  ['u1', 'visto como una persona'],
])('draws the board they had, seen as %s', async (viewer, told) => {
  const map = openMap(6, 4);
  const board = {
    version: 7,
    viewer,
    map: packMap(map),
    backgroundAssetId: null,
    fog: encodeFog(emptyFog(map.width, map.height)),
    tokens: [],
    viewers: [viewer],
  };
  const opinions = [{ ...bug, moment: { ...(bug.moment as object), board } }];
  await open(createFakeFeedback({ reader: true, opinions }));
  fireEvent.click(await screen.findByRole('button', { name: 'Ver el momento' }));
  expect(document.querySelector('.opinion')?.textContent).toContain(`Cambio 7, ${told}`);
  expect(screen.getByLabelText('El tablero que tenía en pantalla')).toBeTruthy();
});

test('settles one and counts those that wait', async () => {
  const feedback = await open();
  expect(await screen.findByText('Sin resolver: 2')).toBeTruthy();
  fireEvent.click(
    screen.getAllByRole('button', { name: 'Marcar como resuelto' })[0] as HTMLElement,
  );
  expect(await screen.findByText('Sin resolver: 1')).toBeTruthy();
  expect(feedback.opinions[0]?.settled).toBe(true);
  feedback.fail('network');
  fireEvent.click(screen.getByRole('button', { name: 'Volver a abrir' }));
  await waitFor(() => expect(screen.getByRole('alert').textContent).not.toBe(''));
  expect(screen.getByText('Sin resolver: 1')).toBeTruthy();
});

test('deletes a settled one for good, only once it is confirmed', async () => {
  const settled = { ...bug, settled: true };
  const feedback = await open(createFakeFeedback({ reader: true, opinions: [settled, praise] }));
  await screen.findByText('Sin resolver: 1');
  const ask = () => fireEvent.click(screen.getByRole('button', { name: 'Borrar' }));
  const dialog = () => within(screen.getByRole('alertdialog'));
  ask();
  fireEvent.click(dialog().getByRole('button', { name: 'Conservar' }));
  expect(screen.queryByRole('alertdialog')).toBeNull();
  expect(feedback.opinions).toHaveLength(2);
  feedback.fail('network');
  ask();
  fireEvent.click(dialog().getByRole('button', { name: 'Borrar' }));
  expect((await dialog().findByRole('alert')).textContent).not.toBe('');
  fireEvent.click(dialog().getByRole('button', { name: 'Conservar' }));
  ask();
  expect(dialog().queryByRole('alert')).toBeNull();
  feedback.fail(null);
  fireEvent.click(dialog().getByRole('button', { name: 'Borrar' }));
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
  expect(screen.queryByText('La puerta no abre.')).toBeNull();
  expect(feedback.opinions.map(({ id }) => id)).toStrictEqual(['f2']);
});

test('does not exist for anybody else, nor its link in the account', async () => {
  await open(createFakeFeedback({ opinions: [bug] }));
  expect(await screen.findByRole('heading', { name: 'No encontrado' })).toBeTruthy();
  expect(document.body.textContent).not.toContain('La puerta no abre');
  cleanup();
  renderApp('/bedian/cuenta', { auth: await signedIn() });
  await screen.findByRole('heading', { name: 'Tu consumo' });
  expect(screen.queryByRole('heading', { name: 'Opiniones' })).toBeNull();
  cleanup();
  renderApp('/bedian/cuenta', {
    auth: await signedIn(),
    feedback: createFakeFeedback({ reader: true }),
  });
  expect(await screen.findByRole('link', { name: /Lo que ha escrito/ })).toBeTruthy();
});
