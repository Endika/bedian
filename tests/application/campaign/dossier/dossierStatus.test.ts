import { describe, expect, test } from 'vitest';
import { emptyDossier } from '../../../../src/application/campaign/dossier/dossierEditor';
import { dossierStatus } from '../../../../src/application/campaign/dossier/dossierStatus';
import {
  id,
  makeDossier,
  makeLinkedDossier,
} from '../../../domain/campaign/dossier/dossierFixtures';

describe('dossierStatus', () => {
  test('a linked and complete dossier has nothing pending', () => {
    const status = dossierStatus(makeLinkedDossier());
    expect(status.pending).toEqual([]);
    expect(status.general).toEqual({ state: 'complete', problems: [] });
    expect(status.sections.scenes).toMatchObject({
      state: 'complete',
      count: 1,
      problems: 0,
    });
    expect(status.items.places[0]).toEqual({
      id: id(2),
      problems: [],
      warnings: [],
    });
  });

  test('an empty dossier misses the general data and has empty sections', () => {
    const status = dossierStatus(emptyDossier());
    expect(status.general.state).toBe('missing');
    expect(status.pending.map((p) => p.target.field)).toEqual(['title', 'premise']);
    expect(status.sections.scenes).toMatchObject({ state: 'empty', count: 0 });
  });

  test('a scene, an encounter and a place without links warn, and the section says how many', () => {
    const status = dossierStatus(makeDossier());
    expect(status.sections.scenes).toMatchObject({
      state: 'warnings',
      warnings: 1,
    });
    expect(status.sections.scenes.noticed.scene_without_place).toBe(1);
    expect(status.sections.encounters.noticed.encounter_without_place).toBe(1);
    expect(status.sections.places.noticed).toMatchObject({
      place_without_map: 1,
      place_unused: 1,
    });
    expect(status.sections.places.warnings).toBe(2);
    expect(status.sections.npcs.state).toBe('complete');
  });

  test('a place used by a scene only is not unused', () => {
    const base = makeLinkedDossier();
    const status = dossierStatus({
      ...base,
      encounters: [{ ...base.encounters[0]!, placeId: null }],
    });
    expect(status.items.places[0]!.warnings).toEqual([]);
  });

  test('a section with a problem and a warning is missing, and the problem comes before the warning', () => {
    const base = makeDossier();
    const status = dossierStatus({
      ...base,
      scenes: [{ ...base.scenes[0]!, title: '' }],
    });
    expect(status.sections.scenes.state).toBe('missing');
    expect(status.pending.slice(0, 2)).toEqual([
      {
        kind: 'required',
        reason: 'too_short',
        target: { section: 'scenes', itemId: id(1), field: 'title' },
      },
      {
        kind: 'warning',
        reason: 'scene_without_place',
        target: { section: 'scenes', itemId: id(1), field: null },
      },
    ]);
  });
});
