import { describe, expect, test } from 'vitest';
import { mergeCompletion } from '../../../../src/application/campaign/dossier/mergeCompletion';
import type { Dossier } from '../../../../src/domain/campaign/dossier/Dossier';
import {
  id,
  makeDossier,
  makeLinkedDossier,
} from '../../../domain/campaign/dossier/dossierFixtures';

/** A dossier with holes, as it was when the AI was asked. */
const sent = (): Dossier => {
  const whole = makeDossier();
  return {
    ...whole,
    premise: '',
    npcs: [{ ...whole.npcs[0]!, goal: '' }],
  };
};
const completed = (): Dossier => {
  const whole = makeLinkedDossier();
  return {
    ...whole,
    places: [{ ...whole.places[0]!, mapId: null }],
    scenes: [...whole.scenes, { ...whole.scenes[0]!, id: id(41), title: 'El fondo' }],
  };
};

describe('mergeCompletion', () => {
  test('fills a dossier nobody touched, and counts what it filled and added', () => {
    const { dossier, ...did } = mergeCompletion(sent(), sent(), completed());
    expect(dossier).toEqual({ ...completed(), encounters: dossier.encounters });
    expect(dossier.encounters[0]).toEqual({ ...sent().encounters[0]!, placeId: id(2) });
    // The premise, a goal, the three lists of the scene and the place of the encounter.
    expect(did).toEqual({ filled: 6, added: 1, left: 0 });
  });

  test('keeps what was written while it worked', () => {
    const now = { ...sent(), premise: 'La mía.', title: 'Otro título' };
    const { dossier, filled } = mergeCompletion(sent(), now, completed());
    expect(dossier.premise).toBe('La mía.');
    expect(dossier.title).toBe('Otro título');
    expect(filled).toBe(5);
  });

  test('does not bring back a text that was emptied while it worked', () => {
    const base = sent();
    const now = { ...base, hook: '', places: [{ ...base.places[0]!, secret: '' }] };
    const { dossier } = mergeCompletion(base, now, completed());
    expect(dossier.hook).toBe('');
    expect(dossier.places[0]!.secret).toBe('');
  });

  test('does not bring back a link that was taken away while it worked', () => {
    const linked = makeLinkedDossier();
    const now = { ...linked, scenes: [{ ...linked.scenes[0]!, npcIds: [] }] };
    expect(mergeCompletion(linked, now, linked).dossier.scenes[0]!.npcIds).toEqual([]);
  });

  test('fills each item with what was proposed for it, also those after the first', () => {
    const base = sent();
    const [first] = base.places;
    const second = { ...first!, id: id(42), secret: '' };
    const now = { ...base, places: [first!, second] };
    const filled = [first!, { ...second, secret: 'Una cripta.' }];
    const { dossier } = mergeCompletion(now, now, { ...now, places: filled });
    expect(dossier.places).toEqual(filled);
  });

  test('counts only what it filled when some holes are left', () => {
    const base = sent();
    const proposal = { ...base, premise: 'Una premisa.' };
    expect(mergeCompletion(base, base, proposal).filled).toBe(1);
  });

  test('does not bring back an item that was removed while it worked, nor the links to it', () => {
    const now = { ...sent(), npcs: [] };
    const { dossier, added } = mergeCompletion(sent(), now, completed());
    expect(dossier.npcs).toEqual([]);
    expect(dossier.scenes.map((scene) => scene.npcIds)).toEqual([[], []]);
    expect(added).toBe(1);
  });

  test('keeps an item that was added while it worked', () => {
    const base = sent();
    const mine = { ...base.places[0]!, id: id(42), name: 'Mío' };
    const { dossier } = mergeCompletion(
      base,
      { ...base, places: [...base.places, mine] },
      completed(),
    );
    expect(dossier.places[1]).toEqual(mine);
  });

  test('does not count what the new items lack as holes of the ones there were', () => {
    const base = makeLinkedDossier();
    const proposal = {
      ...base,
      npcs: [...base.npcs, { ...base.npcs[0]!, id: id(43), goal: '', secret: '' }],
    };
    expect(mergeCompletion(base, base, proposal)).toMatchObject({ filled: 0, added: 1 });
  });
});
