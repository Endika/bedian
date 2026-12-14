import { describe, expect, test } from 'vitest';
import { fieldId, locateIssue } from '../../../../src/ui/campaign/dossier/sections';
import { id, makeDossier } from '../../../domain/campaign/dossier/dossierFixtures';

describe('locateIssue', () => {
  const dossier = makeDossier();

  test('a general field is found by its own id', () => {
    expect(locateIssue(dossier, 'premise')).toEqual({ section: null, fieldId: 'dossier-premise' });
  });

  test('a field of an item is found by the id of that item', () => {
    expect(locateIssue(dossier, 'npcs[0].name')).toEqual({
      section: 'npcs',
      fieldId: fieldId('name', id(3)),
    });
  });

  test('a whole section has no field', () => {
    expect(locateIssue(dossier, 'npcs')).toEqual({ section: 'npcs', fieldId: null });
  });

  test('an item that is not there has no field', () => {
    expect(locateIssue(dossier, 'npcs[7].name')).toEqual({ section: 'npcs', fieldId: null });
  });

  test('an item as a whole has no field', () => {
    expect(locateIssue(dossier, 'npcs[0]')).toEqual({ section: 'npcs', fieldId: null });
  });

  test('the dossier as a whole has no place', () => {
    expect(locateIssue(dossier, '')).toEqual({ section: null, fieldId: null });
  });
});
