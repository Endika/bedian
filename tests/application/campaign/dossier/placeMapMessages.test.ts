import { expect, test } from 'vitest';
import {
  cancelledButKeptMessage,
  EMPTY_LIBRARY_MESSAGE,
  LOADING_MAPS_MESSAGE,
  MISSING_MAP_MESSAGE,
  madeMessage,
  orphanMapMessage,
  pickedMessage,
  RETRY_SAVE_LABEL,
  SAVE_WAITS_FOR_MAP_MESSAGE,
  unlinkedMessage,
  unsavedMapMessage,
} from '../../../../src/application/campaign/dossier/placeMapMessages';

test('the fixed messages', () => {
  expect(MISSING_MAP_MESSAGE).toBe(
    'El mapa de este lugar ya no está en tu mapoteca: se ha borrado o es de otra cuenta. Elige otro, genera uno nuevo o quita el enlace.',
  );
  expect(EMPTY_LIBRARY_MESSAGE).toBe('Tu mapoteca está vacía: genera un mapa o dibuja uno antes.');
  expect(LOADING_MAPS_MESSAGE).toBe('Abriendo tu mapoteca…');
  expect(unlinkedMessage).toBe('Se ha quitado el enlace al mapa. El mapa sigue en tu mapoteca.');
  expect(SAVE_WAITS_FOR_MAP_MESSAGE).toBe(
    'El máster aún está dibujando un mapa: espera a que termine, o cancela la espera, para guardar.',
  );
  expect(RETRY_SAVE_LABEL).toBe('Reintentar guardar el mapa');
});

test('the messages that name a map', () => {
  expect(madeMessage('Cripta')).toBe(
    'Se ha creado el mapa «Cripta» en tu mapoteca y se ha enlazado al lugar. Guarda el dosier para conservar el enlace.',
  );
  expect(pickedMessage('Cripta')).toBe('Se ha enlazado el mapa «Cripta» al lugar.');
  expect(orphanMapMessage('Cripta')).toBe(
    'El mapa «Cripta» se ha guardado en tu mapoteca, pero el lugar ya no está en el dosier: queda sin enlazar.',
  );
  expect(cancelledButKeptMessage('Cripta')).toBe(
    'Has cancelado la espera, pero el mapa «Cripta» ya se había guardado en tu mapoteca: queda sin enlazar a ningún lugar.',
  );
});

test('an unsaved map says why and that it can be tried again', () => {
  expect(unsavedMapMessage('Sin conexión.')).toBe(
    'El mapa está dibujado, pero no se ha guardado. Sin conexión. Puedes reintentar el guardado sin volver a pedirlo a la IA.',
  );
});
