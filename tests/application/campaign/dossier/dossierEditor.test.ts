import { describe, expect, test } from 'vitest';
import {
  type EditorAction,
  editorReducer,
  emptyDossier,
  ITEM_FIELDS,
  ITEM_SECTIONS,
  isDirty,
  startEditing,
} from '../../../../src/application/campaign/dossier/dossierEditor';
import { id, makeDossier } from '../../../domain/campaign/dossier/dossierFixtures';

const NEW_ID = id(99);

const withThree = () =>
  startEditing(
    makeDossier({
      scenes: [
        { id: id(10), title: 'Uno', summary: 'a', placeIds: [] },
        { id: id(11), title: 'Dos', summary: 'b', placeIds: [] },
        { id: id(12), title: 'Tres', summary: 'c', placeIds: [] },
      ],
    }),
  );

const run = (state: ReturnType<typeof startEditing>, ...actions: EditorAction[]) =>
  actions.reduce(editorReducer, state);

const titles = (state: ReturnType<typeof startEditing>) => state.draft.scenes.map((s) => s.title);

describe('startEditing and isDirty', () => {
  test('starts clean, with the draft equal to what was kept', () => {
    const state = startEditing(makeDossier());
    expect(state.saved).toEqual(makeDossier());
    expect(state.draft).toEqual(makeDossier());
    expect(isDirty(state)).toBe(false);
  });

  test('any change makes it dirty and undoing it makes it clean again', () => {
    const edited = run(startEditing(makeDossier()), {
      type: 'edit-general',
      field: 'title',
      value: 'Otra',
    });
    expect(isDirty(edited)).toBe(true);
    const undone = run(edited, {
      type: 'edit-general',
      field: 'title',
      value: 'La mina perdida',
    });
    expect(isDirty(undone)).toBe(false);
  });

  test('keeps what was kept apart from the draft', () => {
    const edited = run(startEditing(makeDossier()), {
      type: 'edit-general',
      field: 'premise',
      value: 'Nueva',
    });
    expect(edited.saved.premise).toBe('Una mina sellada hace cien años.');
    expect(edited.draft.premise).toBe('Nueva');
  });
});

describe('startEditing with a draft', () => {
  test('keeps what was kept apart from what was written, and is dirty', () => {
    const written = makeDossier({ title: 'Escrito' });
    const state = startEditing(makeDossier(), written);
    expect(state.saved).toEqual(makeDossier());
    expect(state.draft).toBe(written);
    expect(isDirty(state)).toBe(true);
  });
});

describe('ITEM_FIELDS', () => {
  test('names the text fields of each section in the order of the form', () => {
    expect(ITEM_FIELDS).toEqual({
      scenes: ['title', 'summary'],
      places: ['name', 'description', 'secret'],
      npcs: ['name', 'role', 'personality', 'goal', 'secret'],
      encounters: ['title', 'where', 'foes', 'notes'],
      treasures: ['name', 'where', 'notes'],
      secrets: ['text', 'revealWhen'],
    });
  });
});

describe('emptyDossier', () => {
  test('has no text and no items', () => {
    expect(emptyDossier()).toEqual({
      title: '',
      premise: '',
      hook: '',
      scenes: [],
      places: [],
      npcs: [],
      encounters: [],
      treasures: [],
      secrets: [],
    });
  });
});

describe('edit-general', () => {
  test.each(['title', 'premise', 'hook'] as const)('changes only the %s', (field) => {
    const before = startEditing(makeDossier());
    const after = run(before, { type: 'edit-general', field, value: 'X' });
    expect(after.draft).toEqual({ ...makeDossier(), [field]: 'X' });
  });
});

describe('add', () => {
  const blank = {
    scenes: { id: NEW_ID, title: '', summary: '', placeIds: [] },
    places: { id: NEW_ID, name: '', description: '', secret: '', mapId: null },
    npcs: {
      id: NEW_ID,
      name: '',
      role: '',
      personality: '',
      goal: '',
      secret: '',
    },
    encounters: {
      id: NEW_ID,
      title: '',
      where: '',
      foes: '',
      notes: '',
      placeId: null,
      foeList: [],
    },
    treasures: { id: NEW_ID, name: '', where: '', notes: '' },
    secrets: { id: NEW_ID, text: '', revealWhen: '' },
  };

  test.each(ITEM_SECTIONS)('puts a blank item at the end of %s', (section) => {
    const before = startEditing(makeDossier());
    const after = run(before, { type: 'add', section, id: NEW_ID });
    expect(after.draft[section]).toEqual([...makeDossier()[section], blank[section]]);
    expect(Object.keys(after.draft[section].at(-1)!)).toEqual(Object.keys(blank[section]));
    expect(isDirty(after)).toBe(true);
  });

  test('leaves the other sections alone', () => {
    const after = run(startEditing(makeDossier()), {
      type: 'add',
      section: 'npcs',
      id: NEW_ID,
    });
    expect(after.draft.scenes).toEqual(makeDossier().scenes);
    expect(after.draft.title).toBe('La mina perdida');
  });
});

describe('edit', () => {
  test('changes a field of the item with that id and nothing else', () => {
    const after = run(withThree(), {
      type: 'edit',
      section: 'scenes',
      id: id(11),
      field: 'title',
      value: 'Segunda',
    });
    expect(after.draft.scenes).toEqual([
      { id: id(10), title: 'Uno', summary: 'a', placeIds: [] },
      { id: id(11), title: 'Segunda', summary: 'b', placeIds: [] },
      { id: id(12), title: 'Tres', summary: 'c', placeIds: [] },
    ]);
  });

  test('keeps the links of the item whose text changes', () => {
    const linked = makeDossier({
      places: [{ id: id(20), name: 'El pozo', description: '', secret: '', mapId: id(90) }],
      encounters: [
        {
          id: id(21),
          title: 'Ratas',
          where: '',
          foes: '',
          notes: '',
          placeId: id(20),
          foeList: [{ monsterId: 'giant-rat', count: 3 }],
        },
      ],
      scenes: [{ id: id(22), title: 'Entrada', summary: '', placeIds: [id(20)] }],
    });
    const edited = (section: 'places' | 'encounters' | 'scenes', at: number, field: string) =>
      run(startEditing(linked), {
        type: 'edit',
        section,
        id: id(at),
        field,
        value: 'X',
      } as EditorAction).draft;
    expect(edited('places', 20, 'name').places).toEqual([{ ...linked.places[0], name: 'X' }]);
    expect(edited('encounters', 21, 'title').encounters).toEqual([
      { ...linked.encounters[0], title: 'X' },
    ]);
    expect(edited('scenes', 22, 'title').scenes).toEqual([{ ...linked.scenes[0], title: 'X' }]);
  });

  test('an id that is not there changes nothing', () => {
    const before = withThree();
    const after = run(before, {
      type: 'edit',
      section: 'scenes',
      id: id(77),
      field: 'title',
      value: 'X',
    });
    expect(after.draft).toEqual(before.draft);
  });
});

describe('move', () => {
  test('moves an item up', () => {
    const after = run(withThree(), {
      type: 'move',
      section: 'scenes',
      id: id(11),
      by: -1,
    });
    expect(titles(after)).toEqual(['Dos', 'Uno', 'Tres']);
  });

  test('moves an item down', () => {
    const after = run(withThree(), {
      type: 'move',
      section: 'scenes',
      id: id(11),
      by: 1,
    });
    expect(titles(after)).toEqual(['Uno', 'Tres', 'Dos']);
  });

  test('the first cannot go up and the last cannot go down', () => {
    const before = withThree();
    expect(run(before, { type: 'move', section: 'scenes', id: id(10), by: -1 })).toBe(before);
    expect(run(before, { type: 'move', section: 'scenes', id: id(12), by: 1 })).toBe(before);
  });

  test('the first can go down and the last can go up', () => {
    const before = withThree();
    expect(titles(run(before, { type: 'move', section: 'scenes', id: id(10), by: 1 }))).toEqual([
      'Dos',
      'Uno',
      'Tres',
    ]);
    expect(titles(run(before, { type: 'move', section: 'scenes', id: id(12), by: -1 }))).toEqual([
      'Uno',
      'Tres',
      'Dos',
    ]);
  });

  test('an id that is not there moves nothing', () => {
    const before = withThree();
    expect(run(before, { type: 'move', section: 'scenes', id: id(77), by: 1 })).toBe(before);
  });
});

describe('remove', () => {
  test('takes out the item with that id', () => {
    const after = run(withThree(), {
      type: 'remove',
      section: 'scenes',
      id: id(11),
    });
    expect(titles(after)).toEqual(['Uno', 'Tres']);
  });

  test('an id that is not there removes nothing', () => {
    const after = run(withThree(), {
      type: 'remove',
      section: 'scenes',
      id: id(77),
    });
    expect(titles(after)).toEqual(['Uno', 'Dos', 'Tres']);
  });
});

describe('restore', () => {
  test('puts a draft written before in place of the draft, keeping what was saved', () => {
    const written = makeDossier({ title: 'Escrito' });
    const state = run(startEditing(makeDossier()), { type: 'restore', dossier: written });
    expect(state.saved).toEqual(makeDossier());
    expect(state.draft).toBe(written);
    expect(isDirty(state)).toBe(true);
  });
});

describe('saved', () => {
  test('takes what was kept as both the saved and the draft, clean', () => {
    const edited = run(startEditing(makeDossier()), {
      type: 'edit-general',
      field: 'title',
      value: 'Otra',
    });
    const kept = run(edited, { type: 'saved', dossier: edited.draft });
    expect(kept.saved).toEqual(edited.draft);
    expect(kept.draft).toEqual(edited.draft);
    expect(isDirty(kept)).toBe(false);
  });
});
