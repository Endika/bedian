import { describe, expect, test } from 'vitest';
import {
  fieldId,
  locateIssue,
  sectionId,
  targetFieldId,
} from '../../../../src/ui/campaign/dossier/sections';
import { id, makeDossier } from '../../../domain/campaign/dossier/dossierFixtures';

describe('locateIssue', () => {
  const dossier = makeDossier();

  test('a general field is found by its own id', () => {
    expect(locateIssue(dossier, 'premise')).toEqual({
      section: null,
      itemId: null,
      fieldId: 'dossier-premise',
    });
  });

  test('a field of an item is found by the id of that item', () => {
    expect(locateIssue(dossier, 'npcs[0].name')).toEqual({
      section: 'npcs',
      itemId: id(3),
      fieldId: fieldId('name', id(3)),
    });
  });

  test('a whole section has no field', () => {
    expect(locateIssue(dossier, 'npcs')).toEqual({ section: 'npcs', itemId: null, fieldId: null });
  });

  test('an item that is not there has no field', () => {
    expect(locateIssue(dossier, 'npcs[7].name')).toEqual({
      section: 'npcs',
      itemId: null,
      fieldId: null,
    });
  });

  test('an item as a whole has no field', () => {
    expect(locateIssue(dossier, 'npcs[0]')).toEqual({
      section: 'npcs',
      itemId: id(3),
      fieldId: null,
    });
  });

  test('the dossier as a whole has no place', () => {
    expect(locateIssue(dossier, '')).toEqual({ section: null, itemId: null, fieldId: null });
  });
});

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
