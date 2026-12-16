import { cleanup, screen, waitFor } from '@testing-library/preact';
import { afterEach, describe, expect, test } from 'vitest';
import pkg from '../../package.json';
import { routes } from '../../src/ui/routes';
import { renderApp } from './renderApp';

afterEach(cleanup);

function renderAt(path: string) {
  renderApp(path);
}

const HEADINGS: Record<string, string> = {
  '/': 'Bedian',
  '/catalogo': 'Catálogo',
  '/compendio': 'Compendio',
  '/mapas': 'Tus mapas',
  '/campanas': 'Tus partidas',
  '/mesa': 'Mesa',
  '/mesa/ajustes': 'Ajustes de la mesa',
  '/unirse': 'Te han invitado a una mesa',
  '/entrar': 'Entrar',
  '/recuperar': 'Recuperar contraseña',
  '/restablecer': 'Elegir contraseña',
  '/cuenta': 'Tu cuenta',
  '/personajes': 'Tus personajes',
  '/personajes/nuevo': 'Nuevo personaje',
  '/privacidad': 'Política de privacidad',
  '/creditos': 'Créditos',
};

describe('renders each route', () => {
  for (const route of routes.filter((r) => !r.fallback && !r.path.includes(':'))) {
    test(route.title, async () => {
      renderAt(`/bedian${route.path}`);
      expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe(
        HEADINGS[route.path],
      );
      const expected =
        route.path === '/' ? 'Bedian · Crónicas de Eriodor' : `${route.title} · Bedian`;
      await waitFor(() => expect(document.title).toBe(expected));
    });
  }
});

test('home shows the brand heading and tagline', () => {
  renderAt('/bedian/');
  expect(screen.getByRole('heading', { level: 1, name: 'Bedian' })).toBeTruthy();
  expect(screen.getByText('Crónicas de Eriodor')).toBeTruthy();
});

test('unknown path shows not found with a link to Inicio', async () => {
  renderAt('/bedian/xyz');
  expect(screen.getByRole('heading', { level: 1, name: 'No encontrado' })).toBeTruthy();
  const link = screen.getByRole('link', { name: 'Volver a Inicio' });
  expect(link.getAttribute('href')).toBe('/bedian/');
  expect(screen.getByText(/Esta sala no aparece en ningún mapa\./)).toBeTruthy();
  await waitFor(() => expect(document.title).toBe('No encontrado · Bedian'));
});

test('shell has skip link, main landmark and main navigation', () => {
  renderAt('/bedian/catalogo');
  expect(screen.getByRole('link', { name: 'Saltar al contenido' }).getAttribute('href')).toBe(
    '#main',
  );
  expect(screen.getByRole('main').id).toBe('main');
  const nav = screen.getByRole('navigation', { name: 'Principal' });
  const links = nav.querySelectorAll('a');
  expect([...links].map((a) => a.textContent)).toEqual([
    'Inicio',
    'Catálogo',
    'Compendio',
    'Entrar',
  ]);
  expect([...links].map((a) => a.getAttribute('href'))).toEqual([
    '/bedian/',
    '/bedian/catalogo',
    '/bedian/compendio',
    '/bedian/entrar',
  ]);
});

test('marks only the current page in the navigation', () => {
  renderAt('/bedian/catalogo');
  const nav = screen.getByRole('navigation', { name: 'Principal' });
  const current = nav.querySelectorAll('[aria-current="page"]');
  expect(current.length).toBe(1);
  expect(current[0]?.textContent).toBe('Catálogo');
});

test('shows the theme toggle in the header', () => {
  renderAt('/bedian/');
  expect(screen.getByRole('button', { name: /^Tema: / })).toBeTruthy();
});

test('footer links to the privacy policy', () => {
  renderAt('/bedian/');
  expect(screen.getByRole('link', { name: 'Privacidad' }).getAttribute('href')).toBe(
    '/bedian/privacidad',
  );
});

test('footer carries the Spanish SRD 5.2.1 attribution with both links', () => {
  renderAt('/bedian/');
  const text = screen.getByText(/Esta obra incluye material procedente/).textContent;
  expect(text).toBe(
    'Esta obra incluye material procedente del documento de referencia del sistema 5.2.1 (“SRD 5.2.1”) de Wizards of the Coast LLC, disponible en https://www.dndbeyond.com/srd. La licencia sobre el SRD 5.2.1 se concede de acuerdo con la licencia internacional de atribución/reconocimiento 4.0 de Creative Commons, disponible en https://creativecommons.org/licenses/by/4.0/legalcode.',
  );
  expect(
    screen.getByRole('link', { name: 'https://www.dndbeyond.com/srd' }).getAttribute('href'),
  ).toBe('https://www.dndbeyond.com/srd');
  expect(
    screen
      .getByRole('link', { name: 'https://creativecommons.org/licenses/by/4.0/legalcode' })
      .getAttribute('href'),
  ).toBe('https://creativecommons.org/licenses/by/4.0/legalcode');
});

test('shows the app version', () => {
  renderAt('/bedian/');
  expect(screen.getByText(`v${pkg.version}`)).toBeTruthy();
  expect(__APP_VERSION__).toBe(pkg.version);
});

test('any path outside the base also shows not found', () => {
  renderAt('/foo');
  expect(screen.getByRole('heading', { level: 1, name: 'No encontrado' })).toBeTruthy();
});

test('privacy page names the processors and points to the account page', () => {
  renderAt('/bedian/privacidad');
  expect(screen.getByText(/Supabase \(Unión Europea\)/)).toBeTruthy();
  expect(screen.getByText(/Amazon Bedrock \(Unión Europea\)/)).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Mi cuenta' }).getAttribute('href')).toBe(
    '/bedian/cuenta',
  );
  expect(screen.getByText(/contraseña solo se guarda cifrada/)).toBeTruthy();
  expect(screen.getByText(/GitHub Pages/)).toBeTruthy();
  expect(screen.getByText(/cláusulas contractuales tipo/)).toBeTruthy();
  expect(screen.getByText(/registros técnicos de seguridad/)).toBeTruthy();
  expect(screen.getByRole('link', { name: 'endika2@gmail.com' }).getAttribute('href')).toBe(
    'mailto:endika2@gmail.com',
  );
});

test('privacy page lists the AI processor', () => {
  renderAt('/bedian/privacidad');
  expect(screen.getByRole('heading', { level: 2, name: 'Inteligencia artificial' })).toBeTruthy();
  expect(
    screen.getByText(/Amazon Bedrock \(AWS\), en una región de la Unión Europea/),
  ).toBeTruthy();
  expect(screen.getByText(/no los datos de tu cuenta/)).toBeTruthy();
  expect(screen.getByText(/Nunca enviamos tu email ni tu contraseña/)).toBeTruthy();
  expect(screen.getByText(/Hoy no se envía nada/)).toBeTruthy();
});
