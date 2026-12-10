import { cleanup, screen } from '@testing-library/preact';
import { afterEach, expect, test } from 'vitest';
import { renderApp } from '../renderApp';

afterEach(cleanup);

test('says what is kept about characters, where, who sees it and how it goes', () => {
  renderApp('/bedian/privacidad');
  const text = document.body.textContent ?? '';
  expect(text).toContain('Si creas personajes, guardamos sus fichas');
  expect(text).toContain('texto libre y opcional de personalidad');
  expect(text).toContain('en la UE, y solo las ves tú');
  expect(text).toContain('se eliminan al instante tu cuenta, tu perfil y tus personajes');
  expect(text).toContain('Puedes borrar y descargar tus datos, personajes incluidos');
  expect(screen.getByRole('heading', { name: 'Política de privacidad' })).toBeTruthy();
});
