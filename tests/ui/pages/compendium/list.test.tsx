import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, expect, test } from 'vitest';
import type { SpellBook } from '../../../../src/application/compendium/CompendiumRepository';
import { spell, spellBook } from '../../../fakes/compendiumData';
import { createFakeCompendium } from '../../../fakes/fakeCompendium';
import { renderApp } from '../../renderApp';

afterEach(cleanup);

const names = () =>
  screen
    .getAllByRole('listitem')
    .filter((item) => item.querySelector('.result-name'))
    .map((item) => item.querySelector('.result-name')?.textContent);

const current = () => `${location.pathname}${location.search}`;

async function openSpells(query = '') {
  const view = renderApp(`/bedian/compendio/conjuros${query}`);
  await screen.findByText(/resultados?$/);
  return view;
}

test('lists the spells sorted by Spanish name with their summary and link', async () => {
  await openSpells();
  expect(screen.getByRole('heading', { level: 1, name: 'Conjuros' })).toBeTruthy();
  expect(names()).toEqual([
    'Bola de fuego',
    'Detectar magia',
    'Inmovilizar persona',
    'Mensaje',
    'Salpicadura ácida',
  ]);
  const link = screen.getByRole('link', { name: /Bola de fuego/ });
  expect(link.getAttribute('href')).toBe('/bedian/compendio/conjuros/fireball');
  expect(link.textContent).toContain('Evocación de nivel 3 · Hechicero, Mago');
});

test('the page loads only the spell chunk', async () => {
  const { compendium } = await openSpells();
  expect(compendium.calls).toEqual(['spells']);
});

test('the breadcrumb goes back to the hub', async () => {
  await openSpells();
  const nav = screen.getByRole('navigation', { name: 'Ruta' });
  expect(within(nav).getByRole('link', { name: 'Compendio' }).getAttribute('href')).toBe(
    '/bedian/compendio',
  );
  expect(within(nav).getByText('Conjuros').getAttribute('aria-current')).toBe('page');
});

test('the count is announced politely and says one result in the singular', async () => {
  await openSpells();
  const count = screen.getByText('5 resultados');
  expect(count.getAttribute('aria-live')).toBe('polite');
  fireEvent.input(screen.getByRole('searchbox', { name: 'Buscar por nombre' }), {
    target: { value: 'bola' },
  });
  await waitFor(() => expect(screen.getByText('1 resultado')).toBeTruthy());
});

test('a search with no match says so in the voice of the game', async () => {
  await openSpells();
  fireEvent.input(screen.getByRole('searchbox', { name: 'Buscar por nombre' }), {
    target: { value: 'zzz' },
  });
  await waitFor(() =>
    expect(screen.getByText(/Ni la bola de cristal ve nada por aquí/)).toBeTruthy(),
  );
  expect(screen.getByText('0 resultados')).toBeTruthy();
  expect(document.querySelector('.results')).toBeNull();
});

test('a select filters and writes its value to the URL', async () => {
  await openSpells();
  fireEvent.change(screen.getByRole('combobox', { name: 'Nivel' }), { target: { value: '0' } });
  await waitFor(() => expect(names()).toEqual(['Mensaje', 'Salpicadura ácida']));
  expect(current()).toBe('/bedian/compendio/conjuros?nivel=0');
  fireEvent.change(screen.getByRole('combobox', { name: 'Clase' }), { target: { value: 'bard' } });
  await waitFor(() => expect(names()).toEqual(['Mensaje']));
  expect(current()).toBe('/bedian/compendio/conjuros?nivel=0&clase=bard');
  fireEvent.change(screen.getByRole('combobox', { name: 'Nivel' }), { target: { value: '' } });
  await waitFor(() =>
    expect(names()).toEqual(['Detectar magia', 'Inmovilizar persona', 'Mensaje']),
  );
  expect(current()).toBe('/bedian/compendio/conjuros?clase=bard');
});

test('the filters start from the URL and the query keeps its words', async () => {
  await openSpells('?q=magia&clase=wizard&concentracion=1');
  expect(names()).toEqual(['Detectar magia']);
  expect(
    (screen.getByRole('searchbox', { name: 'Buscar por nombre' }) as HTMLInputElement).value,
  ).toBe('magia');
  expect((screen.getByRole('combobox', { name: 'Clase' }) as HTMLSelectElement).value).toBe(
    'wizard',
  );
  expect(
    (screen.getByRole('checkbox', { name: 'Concentración' }) as HTMLInputElement).checked,
  ).toBe(true);
  expect((screen.getByRole('combobox', { name: 'Nivel' }) as HTMLSelectElement).value).toBe('');
});

test('clear filters is offered only when something is set, and clears everything', async () => {
  await openSpells();
  expect(screen.queryByRole('button', { name: 'Limpiar filtros' })).toBeNull();
  fireEvent.change(screen.getByRole('combobox', { name: 'Nivel' }), { target: { value: '3' } });
  const clear = await screen.findByRole('button', { name: 'Limpiar filtros' });
  fireEvent.input(screen.getByRole('searchbox', { name: 'Buscar por nombre' }), {
    target: { value: 'bola' },
  });
  fireEvent.click(clear);
  await waitFor(() => expect(names()).toHaveLength(5));
  expect(current()).toBe('/bedian/compendio/conjuros');
  expect(screen.queryByRole('button', { name: 'Limpiar filtros' })).toBeNull();
});

test('going back from a spell returns to the same filtered list', async () => {
  await openSpells('?nivel=3');
  fireEvent.click(screen.getByRole('link', { name: /Bola de fuego/ }));
  await screen.findByRole('heading', { level: 1, name: 'Bola de fuego' });
  expect(current()).toBe('/bedian/compendio/conjuros/fireball');
  history.back();
  await waitFor(() => expect(current()).toBe('/bedian/compendio/conjuros?nivel=3'));
  await waitFor(() => expect(names()).toEqual(['Bola de fuego']));
  expect((screen.getByRole('combobox', { name: 'Nivel' }) as HTMLSelectElement).value).toBe('3');
});

function manySpells(count: number): SpellBook {
  return {
    ...spellBook,
    spells: Array.from({ length: count }, (_, index) =>
      spell({
        id: `s-${index}`,
        name: `Conjuro ${String(index).padStart(3, '0')}`,
        level: index % 2 === 0 ? 1 : 2,
      }),
    ),
  };
}

test('a long list shows sixty results and more on request', async () => {
  const compendium = createFakeCompendium({ spells: async () => manySpells(130) });
  renderApp('/bedian/compendio/conjuros', { compendium });
  await screen.findByText('130 resultados');
  expect(names()).toHaveLength(60);
  const more = screen.getByRole('button', { name: 'Mostrar más (70 restantes)' });
  fireEvent.click(more);
  await waitFor(() => expect(names()).toHaveLength(120));
  fireEvent.click(screen.getByRole('button', { name: 'Mostrar más (10 restantes)' }));
  await waitFor(() => expect(names()).toHaveLength(130));
  expect(screen.queryByRole('button', { name: /Mostrar más/ })).toBeNull();
});

test('showing more starts again when the filters change', async () => {
  const compendium = createFakeCompendium({ spells: async () => manySpells(130) });
  renderApp('/bedian/compendio/conjuros', { compendium });
  await screen.findByText('130 resultados');
  fireEvent.click(screen.getByRole('button', { name: /Mostrar más/ }));
  await waitFor(() => expect(names()).toHaveLength(120));
  fireEvent.change(screen.getByRole('combobox', { name: 'Nivel' }), { target: { value: '1' } });
  await screen.findByText('65 resultados');
  expect(names()).toHaveLength(60);
  expect(screen.getByRole('button', { name: 'Mostrar más (5 restantes)' })).toBeTruthy();
});

test('a failed load says so with a retry that works', async () => {
  const compendium = createFakeCompendium();
  compendium.failNext('spells');
  renderApp('/bedian/compendio/conjuros', { compendium });
  const alert = await screen.findByRole('alert');
  expect(alert.textContent).toContain(
    'Los cuervos mensajeros no llegan: no se ha podido abrir esta página del compendio. Inténtalo de nuevo.',
  );
  expect(alert.textContent).not.toMatch(/offline|Error/);
  fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
  await screen.findByText('5 resultados');
  expect(screen.queryByRole('alert')).toBeNull();
});

test('each category list loads and sorts', async () => {
  const cases: [string, string, string][] = [
    ['bestiario', 'Bestiario', 'Aboleth'],
    ['objetos-magicos', 'Objetos mágicos', 'Arma +1'],
    ['equipo', 'Equipo', 'Arco corto'],
    ['clases', 'Clases', 'Bárbaro'],
    ['especies', 'Especies', 'Humano'],
    ['trasfondos', 'Trasfondos', 'Acólito'],
    ['dotes', 'Dotes', 'Alerta'],
    ['reglas', 'Reglas', 'Agarrado'],
  ];
  for (const [slug, title, first] of cases) {
    const view = renderApp(`/bedian/compendio/${slug}`);
    await screen.findByText(/resultados?$/);
    expect(screen.getByRole('heading', { level: 1, name: title })).toBeTruthy();
    expect(names()[0]).toBe(first);
    view.view.unmount();
  }
});

test('the monster list filters by challenge range', async () => {
  renderApp('/bedian/compendio/bestiario?vdmin=1');
  await screen.findByText('2 resultados');
  expect(names()).toEqual(['Aboleth', 'Dragón rojo adulto']);
  fireEvent.change(screen.getByRole('combobox', { name: 'VD hasta' }), { target: { value: '10' } });
  await waitFor(() => expect(names()).toEqual(['Aboleth']));
  expect(current()).toBe('/bedian/compendio/bestiario?vdmin=1&vdmax=10');
});

test('an unknown category is not found', async () => {
  renderApp('/bedian/compendio/nada');
  expect(await screen.findByRole('heading', { level: 1, name: 'No encontrado' })).toBeTruthy();
});

test('changing the filters replaces the history entry instead of adding one', async () => {
  await openSpells();
  const before = history.length;
  fireEvent.input(screen.getByRole('searchbox', { name: 'Buscar por nombre' }), {
    target: { value: 'bola' },
  });
  await waitFor(() => expect(current()).toBe('/bedian/compendio/conjuros?q=bola'));
  fireEvent.change(screen.getByRole('combobox', { name: 'Nivel' }), { target: { value: '3' } });
  await waitFor(() => expect(current()).toBe('/bedian/compendio/conjuros?q=bola&nivel=3'));
  fireEvent.click(await screen.findByRole('button', { name: 'Limpiar filtros' }));
  await waitFor(() => expect(current()).toBe('/bedian/compendio/conjuros'));
  expect(history.length).toBe(before);
});
