import { cleanup, fireEvent, screen, waitFor } from '@testing-library/preact';
import { afterEach, describe, expect, test } from 'vitest';
import { createRecorder } from '../../../src/application/feedback/recorder';
import { createFakeAuth } from '../../fakes/fakeAuth';
import { createFakeFeedback } from '../../fakes/fakeFeedback';
import { renderApp } from '../renderApp';

afterEach(cleanup);

const signedIn = async () => {
  const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
  await auth.signIn('ana@example.com', 'secret123');
  return auth;
};
const recorder = () => createRecorder({ now: () => new Date('2026-12-29T10:00:00Z') });

const openLetter = async () => {
  fireEvent.click(await screen.findByRole('button', { name: 'Enviar un mensaje' }));
  return screen.getByLabelText('Cuéntalo con tus palabras') as HTMLTextAreaElement;
};
const write = (area: HTMLTextAreaElement, value: string) =>
  fireEvent.input(area, { target: { value } });
const send = () => fireEvent.click(screen.getByRole('button', { name: 'Sellar y enviar' }));

describe('the parchment', () => {
  test('sends what is written with the moment it was opened at', async () => {
    const feedback = createFakeFeedback();
    const seen = recorder();
    seen.failed(new Error('before'));
    renderApp('/bedian/privacidad', { auth: await signedIn(), feedback, recorder: seen });
    const area = await openLetter();
    expect(document.activeElement).toBe(area);
    seen.failed(new Error('after'));
    fireEvent.click(screen.getByRole('radio', { name: 'Tengo una idea' }));
    write(area, 'Más mapas');
    send();
    expect(await screen.findByText('Tu mensaje va de camino')).toBeTruthy();
    expect(feedback.opinions).toMatchObject([
      {
        kind: 'idea',
        message: 'Más mapas',
        moment: { path: '/bedian/privacidad', errors: [{ text: 'Error: before' }] },
      },
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Volver' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  test('sends only the words to whoever takes the tick off', async () => {
    const feedback = createFakeFeedback();
    renderApp('/bedian/privacidad', { auth: await signedIn(), feedback });
    write(await openLetter(), 'x');
    const tick = screen.getByRole('checkbox') as HTMLInputElement;
    expect(tick.checked).toBe(true);
    fireEvent.click(tick);
    send();
    await screen.findByText('Tu mensaje va de camino');
    expect(feedback.opinions).toMatchObject([{ kind: 'bug', moment: null }]);
  });

  test('keeps the words when they cannot be sent, and sends nothing blank', async () => {
    const feedback = createFakeFeedback();
    renderApp('/bedian/privacidad', { auth: await signedIn(), feedback });
    const area = await openLetter();
    write(area, '   ');
    send();
    feedback.fail('too_many');
    write(area, 'Hola');
    send();
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('mañana'));
    expect(area.value).toBe('Hola');
    expect(feedback.opinions).toHaveLength(0);
  });

  test('closes with Escape and gives the focus back', async () => {
    renderApp('/bedian/privacidad', { auth: await signedIn() });
    const button = await screen.findByRole('button', { name: 'Enviar un mensaje' });
    button.focus();
    fireEvent.keyDown(await openLetter(), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  test('is only for whoever has signed in', async () => {
    renderApp('/bedian/privacidad');
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByRole('button', { name: 'Enviar un mensaje' })).toBeNull();
  });
});
