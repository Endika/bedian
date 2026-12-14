import { expect, test } from 'vitest';
import { NETWORK_MESSAGE, UNKNOWN_MESSAGE } from '../../../../src/application/auth/messages';
import type { DossierError } from '../../../../src/application/campaign/dossier/DossierRepository';
import { dossierErrorMessage } from '../../../../src/application/campaign/dossier/dossierMessages';

test('every error has its own message', () => {
  const errors: DossierError[] = ['forbidden', 'conflict', 'invalid', 'network', 'unknown'];
  expect(new Set(errors.map(dossierErrorMessage)).size).toBe(errors.length);
  expect(dossierErrorMessage('network')).toBe(NETWORK_MESSAGE);
  expect(dossierErrorMessage('unknown')).toBe(UNKNOWN_MESSAGE);
  expect(dossierErrorMessage('forbidden')).toBe(
    'El dosier es cosa de quien dirige la mesa: solo esa persona puede abrirlo o cambiarlo.',
  );
  expect(dossierErrorMessage('conflict')).toBe(
    'Alguien ha guardado el dosier mientras lo editabas. Recarga para ver la última versión antes de seguir.',
  );
  expect(dossierErrorMessage('invalid')).toBe(
    'El dosier se pasa de los límites: acorta algún texto o quita elementos y vuelve a guardar.',
  );
});
