import { cleanup, screen } from '@testing-library/preact';
import { afterEach, expect, test } from 'vitest';
import { renderApp } from '../renderApp';

afterEach(cleanup);

const AUTHORS = [
  ['aberration', 'Aberración', 'brain-tentacle', 'Delapouite'],
  ['beast', 'Bestia', 'paw-print', 'Lorc'],
  ['generic', 'Otras criaturas', 'help', 'sbed'],
] as const;

test('names the licence and the source of the icons', async () => {
  renderApp('/bedian/creditos');
  expect(await screen.findByRole('heading', { level: 1, name: 'Créditos' })).toBeTruthy();
  expect(screen.getAllByRole('link', { name: 'game-icons.net' })[0]?.getAttribute('href')).toBe(
    'https://game-icons.net',
  );
  expect(screen.getAllByRole('link', { name: 'CC BY 3.0' })[0]?.getAttribute('href')).toBe(
    'https://creativecommons.org/licenses/by/3.0/',
  );
});

test('lists the fifteen icons, each with its page and its author', async () => {
  renderApp('/bedian/creditos');
  await screen.findByRole('heading', { level: 1, name: 'Créditos' });
  const items = [...(document.querySelectorAll('.credits-list')[0]?.querySelectorAll('li') ?? [])];
  expect(items).toHaveLength(15);
  for (const [, label, name, author] of AUTHORS) {
    const item = items.find((candidate) => candidate.textContent?.startsWith(label));
    expect(item?.textContent).toBe(`${label}: ${name}, de ${author}`);
    const links = item?.querySelectorAll('a') ?? [];
    expect(links[0]?.getAttribute('href')).toBe(
      `https://game-icons.net/1x1/${author.toLowerCase()}/${name}.html`,
    );
    expect(links[1]?.textContent).toBe(author);
    expect(links[1]?.getAttribute('href')).toMatch(/^https:\/\//);
  }
});

test('credits no icons for the props, which are drawn in the app', async () => {
  renderApp('/bedian/creditos');
  await screen.findByRole('heading', { level: 1, name: 'Créditos' });
  expect(screen.queryByRole('heading', { level: 2, name: 'Iconos de objetos' })).toBeNull();
  expect(document.querySelectorAll('.credits-list')).toHaveLength(1);
});

test('shows each icon as a decorative image', async () => {
  renderApp('/bedian/creditos');
  await screen.findByRole('heading', { level: 1, name: 'Créditos' });
  const images = document.querySelectorAll('.credits-list img');
  expect(images).toHaveLength(15);
  for (const image of images) {
    expect(image.getAttribute('alt')).toBe('');
    expect(image.getAttribute('src')).toMatch(/^(?:data:image\/svg\+xml[,;]|.+\.svg$)/);
  }
});

test('is reachable from the footer on any page', () => {
  renderApp('/bedian/catalogo');
  expect(screen.getByRole('link', { name: 'Créditos' }).getAttribute('href')).toBe(
    '/bedian/creditos',
  );
});

test('names the licence of Bedian and where its code is', async () => {
  renderApp('/bedian/creditos');
  expect(await screen.findByRole('heading', { level: 2, name: 'Código fuente' })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'GNU AGPL 3.0' }).getAttribute('href')).toBe(
    'https://www.gnu.org/licenses/agpl-3.0.html',
  );
  expect(screen.getByRole('link', { name: 'GitHub' }).getAttribute('href')).toBe(
    'https://github.com/Endika/bedian',
  );
  expect(screen.getByRole('link', { name: 'Código fuente' }).getAttribute('href')).toBe(
    'https://github.com/Endika/bedian',
  );
});

test('credits each pack of sounds with its page, its author and the CC0 licence', async () => {
  renderApp('/bedian/creditos');
  await screen.findByRole('heading', { level: 2, name: 'Sonidos' });
  const items = [...(screen.getByText('Punch').closest('ul')?.querySelectorAll('li') ?? [])];
  const punch = items.find((item) => item.textContent === 'Golpe: Punch, de qubodup');
  const links = punch?.querySelectorAll('a') ?? [];
  expect(links[0]?.getAttribute('href')).toBe('https://opengameart.org/content/punch');
  expect(links[1]?.getAttribute('href')).toBe('https://opengameart.org/users/qubodup');
  expect(screen.getByRole('link', { name: 'CC0 1.0' }).getAttribute('href')).toBe(
    'https://creativecommons.org/publicdomain/zero/1.0/',
  );
  expect(items).toHaveLength(6);
});
