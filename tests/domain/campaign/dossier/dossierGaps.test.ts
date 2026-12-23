import { describe, expect, test } from 'vitest';
import { dossierGaps } from '../../../../src/domain/campaign/dossier/dossierGaps';
import { id, makeLinkedDossier } from './dossierFixtures';

describe('dossierGaps', () => {
  test('finds nothing in a dossier with every text and link, whether or not its places have a map', () => {
    const whole = makeLinkedDossier();
    expect(dossierGaps(whole)).toEqual([]);
    expect(dossierGaps({ ...whole, places: [{ ...whole.places[0]!, mapId: null }] })).toEqual([]);
  });

  test('misses the creatures of an encounter only when it has none in its list either', () => {
    const whole = makeLinkedDossier();
    const [encounter] = whole.encounters;
    const withFoes = (over: object) =>
      dossierGaps({ ...whole, encounters: [{ ...encounter!, foes: '', ...over }] });
    expect(withFoes({})).toEqual([]);
    expect(withFoes({ foeList: [] })).toEqual([
      { item: { section: 'encounters', id: id(4) }, fields: ['foes'] },
    ]);
    expect(withFoes({ notes: '' })).toEqual([
      { item: { section: 'encounters', id: id(4) }, fields: ['notes'] },
    ]);
  });
});
