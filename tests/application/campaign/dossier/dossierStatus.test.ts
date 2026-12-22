import { describe, expect, test } from 'vitest';
import { emptyDossier } from '../../../../src/application/campaign/dossier/dossierEditor';
import { dossierStatus } from '../../../../src/application/campaign/dossier/dossierStatus';
import { parseDossier } from '../../../../src/domain/campaign/dossier/parseDossier';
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

  test('a place used by an encounter only is not unused', () => {
    const base = makeLinkedDossier();
    const status = dossierStatus({
      ...base,
      scenes: [{ ...base.scenes[0]!, placeIds: [] }],
    });
    expect(status.items.places[0]!.warnings).toEqual([]);
  });

  test('a place used by a scene only is not unused', () => {
    const base = makeLinkedDossier();
    const status = dossierStatus({
      ...base,
      encounters: [{ ...base.encounters[0]!, placeId: null }],
    });
    expect(status.items.places[0]!.warnings).toEqual([]);
  });

  test('required fields are reported by the reason parseDossier gives', () => {
    const base = makeLinkedDossier();
    const draft = {
      ...base,
      title: '  ',
      scenes: [{ ...base.scenes[0]!, title: 'a\nb', summary: 'x'.repeat(1001) }],
      secrets: [{ id: id(6), text: '', revealWhen: '' }],
    };
    const status = dossierStatus(draft);
    const reasons = status.pending.map((p) => [p.target.field, p.reason]);
    expect(reasons).toEqual([
      ['title', 'too_short'],
      ['title', 'new_line'],
      ['summary', 'too_long'],
      ['text', 'too_short'],
    ]);
    expect(status.sections.scenes).toMatchObject({
      state: 'missing',
      problems: 2,
    });
    expect(parseDossier(draft)).toEqual({
      ok: false,
      issue: { path: 'title', reason: 'too_short' },
    });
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

  test('pending follows the order of the page: general, then each section and item', () => {
    const base = makeDossier();
    const status = dossierStatus({
      ...base,
      premise: '',
      scenes: [
        base.scenes[0]!,
        {
          id: id(7),
          title: '',
          summary: '',
          placeIds: [base.places[0]!.id],
          npcIds: [],
          treasureIds: [],
        },
      ],
      encounters: [{ ...base.encounters[0]!, title: '' }],
    });
    expect(status.pending.map((p) => `${p.target.section}/${p.target.itemId}/${p.reason}`)).toEqual(
      [
        'null/null/too_short',
        `scenes/${id(1)}/scene_without_place`,
        `scenes/${id(7)}/too_short`,
        `places/${id(2)}/place_without_map`,
        `encounters/${id(4)}/too_short`,
        `encounters/${id(4)}/encounter_without_place`,
      ],
    );
  });
});
