import { describe, expect, test } from 'vitest';
import { describeIssue } from '../../../../src/application/campaign/dossier/dossierIssueMessages';
import type { DossierIssueReason } from '../../../../src/domain/campaign/dossier/parseDossier';

const CROOKED = 'Este dato ha llegado torcido: recarga el dosier e inténtalo de nuevo.';

describe('describeIssue', () => {
  test.each(['bad_id'] as const)('%s says the data is crooked', (reason) => {
    expect(describeIssue({ path: 'title', reason })).toBe(CROOKED);
  });

  test.each([
    ['new_line', 'Este campo es de una sola línea: quita los saltos de línea.'],
    ['bad_count', 'La cantidad de cada enemigo va de 1 a 20.'],
    [
      'too_big',
      'El dosier entero pesa demasiado: no puede pasar de 24 KB. Acorta textos o quita elementos.',
    ],
  ] as [DossierIssueReason, string][])('%s has its message', (reason, message) => {
    expect(describeIssue({ path: '', reason })).toBe(message);
  });

  test('too many items says the limit of the section', () => {
    const many = (path: string) => describeIssue({ path, reason: 'too_many' });
    expect(many('scenes')).toBe('Hay demasiados elementos en este apartado: como mucho 30.');
    expect(many('places')).toBe('Hay demasiados elementos en este apartado: como mucho 40.');
    for (const list of ['placeIds', 'npcIds', 'treasureIds']) {
      expect(many(`scenes[1].${list}`)).toBe(
        'Hay demasiados elementos en este apartado: como mucho 12.',
      );
    }
    expect(many('encounters[0].foeList')).toBe(
      'Hay demasiados elementos en este apartado: como mucho 12.',
    );
  });
});
