import { cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { ThemeToggle } from '../../../src/ui/theme/ThemeToggle';

beforeEach(() => {
  window.localStorage.clear();
  document.documentElement.removeAttribute('data-theme');
});

afterEach(cleanup);

test('toggle cycles and persists', () => {
  render(<ThemeToggle />);
  const label = () => screen.getByRole('button').getAttribute('aria-label');
  expect(label()).toBe('Tema: sistema');
  expect(screen.getByRole('button').getAttribute('title')).toBe('Tema: sistema');

  fireEvent.click(screen.getByRole('button'));
  expect(label()).toBe('Tema: claro');
  expect(screen.getByRole('button').getAttribute('title')).toBe('Tema: claro');
  expect(window.localStorage.getItem('bedian.theme')).toBe('light');
  expect(document.documentElement.dataset.theme).toBe('light');

  fireEvent.click(screen.getByRole('button'));
  expect(label()).toBe('Tema: oscuro');
  expect(screen.getByRole('button').getAttribute('title')).toBe('Tema: oscuro');
  expect(window.localStorage.getItem('bedian.theme')).toBe('dark');
  expect(document.documentElement.dataset.theme).toBe('dark');

  fireEvent.click(screen.getByRole('button'));
  expect(label()).toBe('Tema: sistema');
  expect(window.localStorage.getItem('bedian.theme')).toBe('system');
  expect(document.documentElement.hasAttribute('data-theme')).toBe(false);
});

test('starts from the stored choice', () => {
  window.localStorage.setItem('bedian.theme', 'dark');
  render(<ThemeToggle />);
  expect(screen.getByRole('button', { name: 'Tema: oscuro' })).toBeTruthy();
});

test('shows an icon and no visible text', () => {
  render(<ThemeToggle />);
  expect(screen.getByRole('button').textContent).toBe('');
  expect(screen.getByRole('button').querySelector('svg')).toBeTruthy();
});

test('is a button that does not submit forms', () => {
  render(<ThemeToggle />);
  expect(screen.getByRole('button').getAttribute('type')).toBe('button');
});
