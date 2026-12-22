import { describe, expect, test } from 'vitest';
import {
  type EditorAction,
  editorReducer,
  emptyDossier,
  ITEM_FIELDS,
  ITEM_SECTIONS,
  isDirty,
  placeLinks,
  startEditing,
} from '../../../../src/application/campaign/dossier/dossierEditor';
import { id, makeDossier } from '../../../domain/campaign/dossier/dossierFixtures';

const NEW_ID = id(99);

const withThree = () =>
  startEditing(
    makeDossier({
      scenes: [
        { id: id(10), title: 'Uno', summary: 'a', placeIds: [], npcIds: [], treasureIds: [] },
        { id: id(11), title: 'Dos', summary: 'b', placeIds: [], npcIds: [], treasureIds: [] },
        { id: id(12), title: 'Tres', summary: 'c', placeIds: [], npcIds: [], treasureIds: [] },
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
      encounters: ['title', 'foes', 'notes'],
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
    scenes: { id: NEW_ID, title: '', summary: '', placeIds: [], npcIds: [], treasureIds: [] },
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
      { id: id(10), title: 'Uno', summary: 'a', placeIds: [], npcIds: [], treasureIds: [] },
      { id: id(11), title: 'Segunda', summary: 'b', placeIds: [], npcIds: [], treasureIds: [] },
      { id: id(12), title: 'Tres', summary: 'c', placeIds: [], npcIds: [], treasureIds: [] },
    ]);
  });

  test('keeps the links of the item whose text changes', () => {
    const linked = makeDossier({
      places: [{ id: id(20), name: 'El pozo', description: '', secret: '', mapId: id(90) }],
      encounters: [
        {
          id: id(21),
          title: 'Ratas',
          foes: '',
          notes: '',
          placeId: id(20),
          foeList: [{ monsterId: 'giant-rat', count: 3 }],
        },
      ],
      scenes: [
        {
          id: id(22),
          title: 'Entrada',
          summary: '',
          placeIds: [id(20)],
          npcIds: [],
          treasureIds: [],
        },
      ],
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

describe('the links', () => {
  const POZO = id(20);
  const SALA = id(21);
  const dossier = () =>
    makeDossier({
      places: [
        { id: POZO, name: 'El pozo', description: '', secret: '', mapId: null },
        { id: SALA, name: 'La sala', description: '', secret: '', mapId: null },
      ],
      encounters: [
        {
          id: id(30),
          title: 'Ratas',
          foes: '3 ratas',
          notes: '',
          placeId: POZO,
          foeList: [{ monsterId: 'giant-rat', count: 3 }],
        },
        {
          id: id(31),
          title: 'Gul',
          foes: '',
          notes: '',
          placeId: null,
          foeList: [],
        },
      ],
      scenes: [
        {
          id: id(40),
          title: 'Entrada',
          summary: '',
          placeIds: [POZO],
          npcIds: [],
          treasureIds: [],
        },
        {
          id: id(41),
          title: 'Salida',
          summary: '',
          placeIds: [POZO, SALA],
          npcIds: [],
          treasureIds: [],
        },
        { id: id(42), title: 'Otra', summary: '', placeIds: [], npcIds: [], treasureIds: [] },
      ],
    });
  const start = () => startEditing(dossier());
  const foes = (state: ReturnType<typeof start>, at = 0) => state.draft.encounters[at]!.foeList;

  test('an encounter takes a place and lets it go', () => {
    const placed = run(start(), { type: 'set-place', id: id(31), placeId: SALA });
    expect(placed.draft.encounters[1]!.placeId).toBe(SALA);
    expect(placed.draft.encounters[0]).toEqual(dossier().encounters[0]);
    const freed = run(placed, { type: 'set-place', id: id(31), placeId: null });
    expect(freed.draft.encounters[1]!.placeId).toBeNull();
  });

  test('a place takes a map and lets it go, and no other item changes', () => {
    const MAP = '00000000-0000-4000-8000-0000000000aa';
    const mapped = run(start(), { type: 'set-place-map', id: POZO, mapId: MAP });
    expect(mapped.draft.places.map((place) => place.mapId)).toStrictEqual([MAP, null]);
    expect(mapped.draft.places[0]).toEqual({ ...dossier().places[0], mapId: MAP });
    expect(mapped.draft.places[1]).toEqual(dossier().places[1]);
    expect(mapped.draft.encounters).toEqual(dossier().encounters);
    const freed = run(mapped, { type: 'set-place-map', id: POZO, mapId: null });
    expect(freed.draft.places).toEqual(dossier().places);
  });

  test('picking a creature adds it once, with one', () => {
    const added = run(start(), { type: 'add-foe', id: id(31), monsterId: 'goblin' });
    expect(foes(added, 1)).toEqual([{ monsterId: 'goblin', count: 1 }]);
  });

  test('picking one that is there adds one to its count, up to the most', () => {
    const more = run(start(), { type: 'add-foe', id: id(30), monsterId: 'giant-rat' });
    expect(foes(more)).toEqual([{ monsterId: 'giant-rat', count: 4 }]);
    const two = run(start(), { type: 'add-foe', id: id(30), monsterId: 'goblin' });
    const again = run(two, { type: 'add-foe', id: id(30), monsterId: 'goblin' });
    expect(foes(again)).toEqual([
      { monsterId: 'giant-rat', count: 3 },
      { monsterId: 'goblin', count: 2 },
    ]);
    const full = run(more, {
      type: 'set-foe-count',
      id: id(30),
      monsterId: 'giant-rat',
      count: 20,
    });
    expect(foes(run(full, { type: 'add-foe', id: id(30), monsterId: 'giant-rat' }))).toEqual([
      { monsterId: 'giant-rat', count: 20 },
    ]);
  });

  test('a thirteenth kind of creature is not added, and a twelfth is', () => {
    const twelve = (n: number) =>
      Array.from({ length: n }, (_, at) => ({ monsterId: `m-${at}`, count: 1 }));
    const eleven = startEditing(
      makeDossier({
        encounters: [{ ...dossier().encounters[0]!, foeList: twelve(11) }],
      }),
    );
    const full = run(eleven, { type: 'add-foe', id: id(30), monsterId: 'new' });
    expect(foes(full)).toHaveLength(12);
    const again = run(full, { type: 'add-foe', id: id(30), monsterId: 'newer' });
    expect(foes(again)).toEqual(foes(full));
  });

  test('the count stays from 1 to 20, whole', () => {
    const set = (count: number) =>
      foes(run(start(), { type: 'set-foe-count', id: id(30), monsterId: 'giant-rat', count }))[0]!
        .count;
    expect(set(0)).toBe(1);
    expect(set(1)).toBe(1);
    expect(set(2.9)).toBe(2);
    expect(set(20)).toBe(20);
    expect(set(21)).toBe(20);
    expect(set(-4)).toBe(1);
  });

  test('a count for a creature that is not there changes nothing', () => {
    const same = run(start(), { type: 'set-foe-count', id: id(30), monsterId: 'x', count: 5 });
    expect(foes(same)).toEqual(dossier().encounters[0]!.foeList);
  });

  test('removing a creature leaves the others', () => {
    const two = run(start(), { type: 'add-foe', id: id(30), monsterId: 'goblin' });
    const one = run(two, { type: 'remove-foe', id: id(30), monsterId: 'giant-rat' });
    expect(foes(one)).toEqual([{ monsterId: 'goblin', count: 1 }]);
  });

  test('the text of the encounter is never touched by its links', () => {
    const after = run(
      start(),
      { type: 'set-place', id: id(30), placeId: null },
      { type: 'remove-foe', id: id(30), monsterId: 'giant-rat' },
    );
    expect(after.draft.encounters[0]).toMatchObject({
      foes: '3 ratas',
    });
  });

  test('a scene ticks and unticks its places', () => {
    const ticked = run(start(), { type: 'toggle-scene-place', id: id(42), placeId: SALA });
    expect(ticked.draft.scenes[2]!.placeIds).toEqual([SALA]);
    const both = run(ticked, { type: 'toggle-scene-place', id: id(42), placeId: POZO });
    expect(both.draft.scenes[2]!.placeIds).toEqual([SALA, POZO]);
    const one = run(both, { type: 'toggle-scene-place', id: id(42), placeId: SALA });
    expect(one.draft.scenes[2]!.placeIds).toEqual([POZO]);
    expect(one.draft.scenes[0]).toEqual(dossier().scenes[0]);
  });

  test('a scene does not take a thirteenth place, but lets one go when it has twelve', () => {
    const twelve = Array.from({ length: 12 }, (_, at) => id(100 + at));
    const state = startEditing(
      makeDossier({
        scenes: [
          { id: id(40), title: 'A', summary: '', placeIds: twelve, npcIds: [], treasureIds: [] },
        ],
      }),
    );
    const same = run(state, { type: 'toggle-scene-place', id: id(40), placeId: id(200) });
    expect(same.draft.scenes[0]!.placeIds).toEqual(twelve);
    const less = run(state, { type: 'toggle-scene-place', id: id(40), placeId: twelve[0]! });
    expect(less.draft.scenes[0]!.placeIds).toHaveLength(11);
    const eleven = run(less, { type: 'toggle-scene-place', id: id(40), placeId: id(200) });
    expect(eleven.draft.scenes[0]!.placeIds).toHaveLength(12);
  });

  describe('the people and the treasures of a scene', () => {
    const cast = [
      { section: 'npcs', field: 'npcIds' },
      { section: 'treasures', field: 'treasureIds' },
    ] as const;

    test.each(cast)(
      'are ticked and unticked in that scene only: $section',
      ({ section, field }) => {
        const tick = (itemId: string) =>
          ({ type: 'toggle-scene-cast', id: id(41), section, itemId }) as const;
        const two = run(start(), tick(id(70)), tick(id(71)));
        expect(two.draft.scenes[1]).toEqual({ ...dossier().scenes[1]!, [field]: [id(70), id(71)] });
        expect(two.draft.scenes[0]).toEqual(dossier().scenes[0]);
        expect(run(two, tick(id(70))).draft.scenes[1]![field]).toEqual([id(71)]);
      },
    );

    test.each(cast)('go from every scene when they are removed: $section', ({ section, field }) => {
      const gone = makeDossier()[section][0]!.id;
      const [first] = makeDossier().scenes;
      const before = startEditing(
        makeDossier({
          scenes: [
            { ...first!, [field]: [gone, id(71)] },
            { ...first!, id: id(41), [field]: [id(71)] },
          ],
        }),
      );
      const after = run(before, { type: 'remove', section, id: gone });
      expect(after.draft[section]).toEqual([]);
      expect(after.draft.scenes.map((scene) => scene[field])).toEqual([[id(71)], [id(71)]]);
      expect(after.draft.scenes[1]).toBe(before.draft.scenes[1]);
    });

    test('removing one leaves the others of its section', () => {
      const [marta] = makeDossier().npcs;
      const before = startEditing(makeDossier({ npcs: [marta!, { ...marta!, id: id(72) }] }));
      const after = run(before, { type: 'remove', section: 'npcs', id: marta!.id });
      expect(after.draft.npcs.map((npc) => npc.id)).toEqual([id(72)]);
    });
  });

  describe('a new place made from a scene', () => {
    const add = (sceneId: string, placeId = NEW_ID): EditorAction => ({
      type: 'add-place-to-scene',
      id: sceneId,
      placeId,
      name: 'La cripta',
      description: 'Fría.',
    });

    test('joins the places with only its name and description, and the scene takes it', () => {
      const before = start();
      const after = run(before, add(id(42)));
      expect(after.draft.places.at(-1)).toEqual({
        id: NEW_ID,
        name: 'La cripta',
        description: 'Fría.',
        secret: '',
        mapId: null,
      });
      expect(after.draft.places).toHaveLength(before.draft.places.length + 1);
      expect(after.draft.scenes[2]!.placeIds).toEqual([NEW_ID]);
      expect(after.draft.scenes[0]).toBe(before.draft.scenes[0]);
      expect(after.draft.scenes[1]).toBe(before.draft.scenes[1]);
    });

    test('goes after the places the scene already has', () => {
      const after = run(
        start(),
        { type: 'toggle-scene-place', id: id(42), placeId: SALA },
        add(id(42)),
      );
      expect(after.draft.scenes[2]!.placeIds).toEqual([SALA, NEW_ID]);
    });

    test('changes nothing for a scene that is not there', () => {
      const before = start();
      expect(run(before, add(id(777))).draft).toBe(before.draft);
    });

    test('changes nothing when the scene has twelve places', () => {
      const twelve = Array.from({ length: 12 }, (_, at) => id(100 + at));
      const before = startEditing(
        makeDossier({
          scenes: [
            { id: id(40), title: 'A', summary: '', placeIds: twelve, npcIds: [], treasureIds: [] },
          ],
        }),
      );
      expect(run(before, add(id(40))).draft).toBe(before.draft);
    });

    test('changes nothing when the dossier has forty places, and takes the fortieth', () => {
      const places = (count: number) =>
        Array.from({ length: count }, (_, at) => ({
          id: id(200 + at),
          name: `Sala ${at}`,
          description: '',
          secret: '',
          mapId: null,
        }));
      const scene = {
        id: id(40),
        title: 'A',
        summary: '',
        placeIds: [],
        npcIds: [],
        treasureIds: [],
      };
      const full = startEditing(makeDossier({ places: places(40), scenes: [scene] }));
      expect(run(full, add(id(40))).draft).toBe(full.draft);
      const almost = startEditing(makeDossier({ places: places(39), scenes: [scene] }));
      expect(run(almost, add(id(40))).draft.places).toHaveLength(40);
    });
  });

  test('placeLinks counts the encounters and the scenes that point at a place', () => {
    expect(placeLinks(dossier(), POZO)).toEqual({ encounters: 1, scenes: 2 });
    expect(placeLinks(dossier(), SALA)).toEqual({ encounters: 0, scenes: 1 });
    expect(placeLinks(dossier(), id(77))).toEqual({ encounters: 0, scenes: 0 });
  });

  test('removing a place takes the links to it away, and only those', () => {
    const before = start();
    const after = run(before, { type: 'remove', section: 'places', id: POZO });
    expect(after.draft.places.map((place) => place.id)).toEqual([SALA]);
    expect(after.draft.encounters[0]!.placeId).toBeNull();
    expect(after.draft.encounters[0]!.foes).toBe('3 ratas');
    expect(after.draft.encounters[0]!.foeList).toEqual(dossier().encounters[0]!.foeList);
    expect(after.draft.scenes.map((scene) => scene.placeIds)).toEqual([[], [SALA], []]);
    expect(after.draft.scenes[2]).toBe(before.draft.scenes[2]);
    expect(after.draft.encounters[1]).toBe(before.draft.encounters[1]);
  });

  test('removing a place nothing points at leaves the rest as it was', () => {
    const lone = startEditing(dossier());
    const after = run(lone, { type: 'remove', section: 'places', id: SALA });
    expect(after.draft.encounters).toEqual(lone.draft.encounters);
    expect(after.draft.scenes[0]).toBe(lone.draft.scenes[0]);
    expect(after.draft.scenes[1]!.placeIds).toEqual([POZO]);
  });
});
