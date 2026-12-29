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
  expect(text).toContain(
    'se eliminan al instante tu cuenta, tu perfil, tus personajes, tus mapas, tus campañas, tus tiradas y los mensajes que nos hayas mandado',
  );
  expect(text).toContain(
    'Si creas mapas, guardamos sus datos (nombre, rejilla, muros, zonas, luces y fichas) en las mismas condiciones.',
  );
  expect(text).toContain(
    'guardamos su título, el perfil de reglas y quién participa y con qué papel (de momento, solo tú)',
  );
  expect(text).toContain('solo ven la campaña quienes participan');
  expect(text).toContain('cuántas personas participan en cada una, nunca sus identificadores');
  expect(text).toContain(
    'Puedes borrar y descargar tus datos, personajes, mapas, campañas y tiradas incluidos',
  );
  expect(text).toContain(
    'Cada tirada de dados se hace en nuestro servidor y se guarda con quién la hizo, la notación, el motivo que escribas (hasta 80 caracteres), el resultado y la fecha',
  );
  expect(text).toContain('la ven quienes participan en la campaña y se incluye en tu descarga');
  expect(text).toContain('Lo que ocurre en una mesa se anota en el registro de la partida');
  expect(text).toContain('o solo el máster o la persona a quien va dirigido');
  expect(text).toContain('Se borra con la campaña o con tu cuenta.');
  expect(text).toContain(
    'puedes anotar lo que salió en dados de verdad: se guarda y se descarga como cualquier otra tirada, marcada como «dado físico», y es siempre pública',
  );
  expect(text).toContain(
    'Si subes imágenes, como el fondo de un mapa, tu navegador las recodifica antes de enviarlas (así no llevan los datos de la cámara ni la ubicación) y se guardan como ficheros privados',
  );
  expect(text).toContain('La lista de tus ficheros se incluye en tu descarga.');
  expect(text).toContain(
    'Cloudflare (R2, con jurisdicción de la Unión Europea) guarda los ficheros que subes y actúa como encargado del tratamiento.',
  );
  expect(text).toContain('Cloudflare Turnstile comprueba en el registro');
  expect(
    screen.getByRole('link', { name: 'política de privacidad de Turnstile' }).getAttribute('href'),
  ).toBe('https://www.cloudflare.com/turnstile-privacy-policy/');
  expect(text).toContain('Tus ficheros se borran del almacén antes que la cuenta.');
  expect(screen.getByRole('heading', { name: 'Política de privacidad' })).toBeTruthy();
});
