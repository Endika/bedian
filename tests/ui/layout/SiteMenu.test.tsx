import { cleanup, fireEvent, screen, within } from '@testing-library/preact';
import { afterEach, describe, expect, test } from 'vitest';
import { renderApp } from '../renderApp';

afterEach(cleanup);

const button = () => screen.getByRole('button', { name: 'Menú' });
const nav = () => screen.queryByRole('navigation', { name: 'Principal' });

describe('the way around the site from the table', () => {
  test('is put away behind a button, which says whether it is open', () => {
    renderApp('/bedian/mesa');
    expect(nav()).toBeNull();
    expect(button().getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(button());
    expect(button().getAttribute('aria-expanded')).toBe('true');
    expect(within(nav() as HTMLElement).getByRole('link', { name: 'Compendio' })).toBeTruthy();
    fireEvent.click(button());
    expect(nav()).toBeNull();
  });

  test('Escape shuts it and gives the keyboard back to the button, and other keys do not', () => {
    renderApp('/bedian/mesa');
    fireEvent.click(button());
    const link = within(nav() as HTMLElement).getByRole('link', { name: 'Compendio' });
    link.focus();
    fireEvent.keyDown(link, { key: 'a' });
    expect(nav()).toBeTruthy();
    fireEvent.keyDown(link, { key: 'Escape' });
    expect(nav()).toBeNull();
    expect(document.activeElement).toBe(button());
  });

  test('pressing anywhere else shuts it, and pressing in it does not', () => {
    renderApp('/bedian/mesa');
    fireEvent.click(button());
    fireEvent.pointerDown(nav() as HTMLElement);
    expect(nav()).toBeTruthy();
    fireEvent.pointerDown(document.body);
    expect(nav()).toBeNull();
  });

  test('stands in plain sight on every other page', () => {
    renderApp('/bedian/compendio');
    expect(nav()).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Menú' })).toBeNull();
  });
});
