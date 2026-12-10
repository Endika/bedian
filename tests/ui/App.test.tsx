import { cleanup, render, screen } from '@testing-library/preact';
import { afterEach, expect, test } from 'vitest';
import { App } from '../../src/ui/App';

afterEach(cleanup);

test('renders the app title', () => {
  render(<App />);
  expect(screen.getByRole('heading', { name: 'Bedian' })).toBeTruthy();
  expect(screen.getByText('Crónicas de Eriodor')).toBeTruthy();
});

test('shows the theme toggle', () => {
  render(<App />);
  expect(screen.getByRole('button', { name: /^Tema: / })).toBeTruthy();
});
