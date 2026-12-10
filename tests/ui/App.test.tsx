import { render, screen } from '@testing-library/preact';
import { expect, test } from 'vitest';
import { App } from '../../src/ui/App';

test('renders the app title', () => {
  render(<App />);
  expect(screen.getByRole('heading', { name: 'Bedian' })).toBeTruthy();
  expect(screen.getByText('Crónicas de Eriodor')).toBeTruthy();
});
