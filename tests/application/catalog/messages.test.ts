import { expect, test } from 'vitest';
import { DOSSIER_UNSAVED_MESSAGE } from '../../../src/application/catalog/messages';

test('says the campaign exists and where to try the dossier again', () => {
  expect(DOSSIER_UNSAVED_MESSAGE).toBe(
    'La campaña está creada, pero el dosier no se ha podido guardar. Vuelve a intentarlo desde el dosier.',
  );
});
