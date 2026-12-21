import { describe, expect, test } from 'vitest';
import { fieldId, sectionId, targetFieldId } from '../../../../src/ui/campaign/dossier/sections';
import { id } from '../../../domain/campaign/dossier/dossierFixtures';

describe('targetFieldId', () => {
  test('a general field is its own id', () => {
    expect(targetFieldId({ section: null, itemId: null, field: 'premise' })).toBe(
      'dossier-premise',
    );
  });

  test('a field of an item is found by the id of that item', () => {
    expect(targetFieldId({ section: 'npcs', itemId: id(3), field: 'role' })).toBe(
      fieldId('role', id(3)),
    );
  });

  test('an item as a whole is reached by its first field', () => {
    expect(targetFieldId({ section: 'places', itemId: id(2), field: null })).toBe(
      fieldId('name', id(2)),
    );
    expect(targetFieldId({ section: 'secrets', itemId: id(6), field: null })).toBe(
      fieldId('text', id(6)),
    );
  });

  test('a section is reached by its heading', () => {
    expect(sectionId('npcs')).toBe('dossier-section-npcs');
  });
});
