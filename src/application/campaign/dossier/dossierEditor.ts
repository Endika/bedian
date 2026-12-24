import type { Dossier, DossierEncounter } from '../../../domain/campaign/dossier/Dossier';
import {
  DOSSIER_SECTIONS,
  MAX_FOE_COUNT,
  MAX_LINKED,
} from '../../../domain/campaign/dossier/parseDossier';

export const ITEM_SECTIONS = [
  'scenes',
  'places',
  'npcs',
  'encounters',
  'treasures',
  'secrets',
] as const;

export type ItemSection = (typeof ITEM_SECTIONS)[number];
export type GeneralField = 'title' | 'premise' | 'hook';
export type DossierItem<S extends ItemSection> = Dossier[S][number];
/** The lists of a scene with who and what appears in it, by the section they come from. */
export const CAST_FIELDS = { npcs: 'npcIds', treasures: 'treasureIds' } as const;
export type CastSection = keyof typeof CAST_FIELDS;
type LinkField =
  'portrait' | 'placeIds' | 'npcIds' | 'treasureIds' | 'mapId' | 'placeId' | 'foeList';
/** The text fields of an item: the ones a person types. */
export type ItemField<S extends ItemSection> = Exclude<
  Extract<keyof DossierItem<S>, string>,
  'id' | LinkField
>;

/** What the person has typed and what the database holds, side by side. */
export type EditorState = { saved: Dossier; draft: Dossier };

type ItemAction<S extends ItemSection> =
  | { type: 'add'; section: S; id: string }
  | { type: 'edit'; section: S; id: string; field: string; value: string }
  | { type: 'move'; section: S; id: string; by: -1 | 1 }
  | { type: 'remove'; section: S; id: string };

type LinkAction =
  | { type: 'set-place-map'; id: string; mapId: string | null }
  | { type: 'set-portrait'; id: string; portrait: string | null }
  | { type: 'set-place'; id: string; placeId: string | null }
  | { type: 'add-foe'; id: string; monsterId: string }
  | { type: 'set-foe-count'; id: string; monsterId: string; count: number }
  | { type: 'set-foe-name'; id: string; monsterId: string; name: string }
  | { type: 'remove-foe'; id: string; monsterId: string }
  | { type: 'toggle-scene-place'; id: string; placeId: string }
  | { type: 'toggle-scene-cast'; id: string; section: CastSection; itemId: string }
  | { type: 'add-place-to-scene'; id: string; placeId: string; name: string; description: string };

export type EditorAction =
  | LinkAction
  | { type: 'edit-general'; field: GeneralField; value: string }
  | { [S in ItemSection]: ItemAction<S> }[ItemSection]
  | { type: 'restore'; dossier: Dossier }
  | { type: 'saved'; dossier: Dossier };

type Item = { id: string } & Record<string, unknown>;

const BLANK = {
  scenes: { title: '', summary: '' },
  places: { name: '', description: '', secret: '' },
  npcs: { name: '', role: '', personality: '', goal: '', secret: '' },
  encounters: { title: '', foes: '', notes: '' },
  treasures: { name: '', where: '', notes: '' },
  secrets: { text: '', revealWhen: '' },
} as const satisfies { [S in ItemSection]: Record<ItemField<S>, ''> };

/** What the links of a new item hold; the editor only types text, so the links are kept as they are. */
export const NO_LINKS = {
  scenes: { placeIds: [], npcIds: [], treasureIds: [] },
  places: { mapId: null },
  npcs: {},
  encounters: { placeId: null, foeList: [] },
  treasures: {},
  secrets: {},
} as const;

/** The names of the text fields of each section, in the order of the form. */
export const ITEM_FIELDS: Record<ItemSection, readonly string[]> = {
  scenes: Object.keys(BLANK.scenes),
  places: Object.keys(BLANK.places),
  npcs: Object.keys(BLANK.npcs),
  encounters: Object.keys(BLANK.encounters),
  treasures: Object.keys(BLANK.treasures),
  secrets: Object.keys(BLANK.secrets),
};

export const emptyDossier = (): Dossier => ({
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

/** `draft` is what was written on top of `dossier`, when something was; with none, they are the same. */
export const startEditing = (dossier: Dossier, draft: Dossier = dossier): EditorState => ({
  saved: dossier,
  draft,
});

export const isDirty = (state: EditorState): boolean =>
  JSON.stringify(state.saved) !== JSON.stringify(state.draft);

const items = (dossier: Dossier, section: ItemSection) => dossier[section] as readonly Item[];

const withItems = (dossier: Dossier, section: ItemSection, next: readonly Item[]): Dossier => ({
  ...dossier,
  [section]: next,
});

function swap(list: readonly Item[], from: number, to: number): readonly Item[] {
  const next = [...list];
  [next[from], next[to]] = [next[to]!, next[from]!];
  return next;
}

function moved(state: EditorState, section: ItemSection, id: string, by: -1 | 1): EditorState {
  const list = items(state.draft, section);
  const from = list.findIndex((item) => item.id === id);
  const to = from + by;
  if (from < 0 || to < 0 || to >= list.length) return state;
  return {
    ...state,
    draft: withItems(state.draft, section, swap(list, from, to)),
  };
}

/** How many encounters and scenes point at a place. */
export function placeLinks(
  dossier: Dossier,
  placeId: string,
): { encounters: number; scenes: number } {
  return {
    encounters: dossier.encounters.filter((encounter) => encounter.placeId === placeId).length,
    scenes: dossier.scenes.filter((scene) => scene.placeIds.includes(placeId)).length,
  };
}

/** The dossier without the place and without any link to it; the texts that named it stay. */
function withoutPlace(dossier: Dossier, placeId: string): Dossier {
  return {
    ...dossier,
    places: dossier.places.filter((place) => place.id !== placeId),
    encounters: dossier.encounters.map((encounter) =>
      encounter.placeId === placeId ? { ...encounter, placeId: null } : encounter,
    ),
    scenes: dossier.scenes.map((scene) =>
      scene.placeIds.includes(placeId)
        ? { ...scene, placeIds: scene.placeIds.filter((id) => id !== placeId) }
        : scene,
    ),
  };
}

const clampCount = (count: number): number =>
  Math.min(MAX_FOE_COUNT, Math.max(1, Math.trunc(count)));

function changedFoes(
  encounter: DossierEncounter,
  action: Extract<LinkAction, { monsterId: string }>,
): DossierEncounter['foeList'] {
  const foes = encounter.foeList;
  const known = foes.some((foe) => foe.monsterId === action.monsterId);
  switch (action.type) {
    case 'add-foe':
      if (known) {
        return foes.map((foe) =>
          foe.monsterId === action.monsterId ? { ...foe, count: clampCount(foe.count + 1) } : foe,
        );
      }
      return foes.length >= MAX_LINKED
        ? foes
        : [...foes, { monsterId: action.monsterId, count: 1 }];
    case 'set-foe-count':
      return foes.map((foe) =>
        foe.monsterId === action.monsterId ? { ...foe, count: clampCount(action.count) } : foe,
      );
    case 'set-foe-name':
      return foes.map(({ name, ...foe }) => {
        const called = foe.monsterId === action.monsterId ? action.name : name;
        return called ? { ...foe, name: called } : foe;
      });
    case 'remove-foe':
      return foes.filter((foe) => foe.monsterId !== action.monsterId);
  }
}

function toggled(ids: readonly string[], id: string): readonly string[] {
  if (ids.includes(id)) return ids.filter((linkedId) => linkedId !== id);
  return ids.length >= MAX_LINKED ? ids : [...ids, id];
}

const isCast = (section: ItemSection): section is CastSection => section in CAST_FIELDS;

/** The dossier without the person or treasure and without the scenes' links to it. */
function withoutCast(dossier: Dossier, section: CastSection, id: string): Dossier {
  const field = CAST_FIELDS[section];
  return {
    ...withItems(
      dossier,
      section,
      items(dossier, section).filter((item) => item.id !== id),
    ),
    scenes: dossier.scenes.map((scene) =>
      scene[field].includes(id) ? { ...scene, [field]: toggled(scene[field], id) } : scene,
    ),
  };
}

/** A new place, with only its name and description, and the scene that takes it; nothing changes when either is full. */
function withNewPlace(
  dossier: Dossier,
  action: Extract<LinkAction, { type: 'add-place-to-scene' }>,
): Dossier {
  const scene = dossier.scenes.find((candidate) => candidate.id === action.id);
  if (!scene || scene.placeIds.length >= MAX_LINKED) return dossier;
  if (dossier.places.length >= DOSSIER_SECTIONS.places.max) return dossier;
  const place = {
    id: action.placeId,
    ...BLANK.places,
    ...NO_LINKS.places,
    name: action.name,
    description: action.description,
  };
  return {
    ...dossier,
    places: [...dossier.places, place],
    scenes: dossier.scenes.map((candidate) =>
      candidate === scene
        ? { ...candidate, placeIds: [...candidate.placeIds, action.placeId] }
        : candidate,
    ),
  };
}

/** Only places take a map, only encounters take a place and foes, and only scenes take places, people and treasures. */
function linked(dossier: Dossier, action: LinkAction): Dossier {
  if (action.type === 'set-place-map') {
    return {
      ...dossier,
      places: dossier.places.map((place) =>
        place.id === action.id ? { ...place, mapId: action.mapId } : place,
      ),
    };
  }
  if (action.type === 'set-portrait') {
    return {
      ...dossier,
      npcs: dossier.npcs.map(({ portrait, ...npc }) => {
        const worn = npc.id === action.id ? action.portrait : portrait;
        return worn ? { ...npc, portrait: worn } : npc;
      }),
    };
  }
  if (action.type === 'add-place-to-scene') return withNewPlace(dossier, action);
  if (action.type === 'toggle-scene-place' || action.type === 'toggle-scene-cast') {
    const [field, id] =
      action.type === 'toggle-scene-place'
        ? (['placeIds', action.placeId] as const)
        : ([CAST_FIELDS[action.section], action.itemId] as const);
    return {
      ...dossier,
      scenes: dossier.scenes.map((scene) =>
        scene.id === action.id ? { ...scene, [field]: toggled(scene[field], id) } : scene,
      ),
    };
  }
  return {
    ...dossier,
    encounters: dossier.encounters.map((encounter) => {
      if (encounter.id !== action.id) return encounter;
      if (action.type === 'set-place') return { ...encounter, placeId: action.placeId };
      return { ...encounter, foeList: changedFoes(encounter, action) };
    }),
  };
}

const LINK_ACTIONS: ReadonlySet<string> = new Set([
  'set-place-map',
  'set-portrait',
  'set-place',
  'add-foe',
  'set-foe-count',
  'set-foe-name',
  'remove-foe',
  'toggle-scene-place',
  'toggle-scene-cast',
  'add-place-to-scene',
]);

const isLinkAction = (action: EditorAction): action is LinkAction => LINK_ACTIONS.has(action.type);

/** Every change the editor makes to the dossier, as a pure step; the moves that cannot happen answer the same state. */
export function editorReducer(state: EditorState, action: EditorAction): EditorState {
  if (action.type === 'saved') return startEditing(action.dossier);
  if (action.type === 'restore') return { ...state, draft: action.dossier };
  if (action.type === 'edit-general') {
    return {
      ...state,
      draft: { ...state.draft, [action.field]: action.value },
    };
  }
  if (isLinkAction(action)) return { ...state, draft: linked(state.draft, action) };
  if (action.type === 'move') return moved(state, action.section, action.id, action.by);
  if (action.type === 'remove' && action.section === 'places') {
    return { ...state, draft: withoutPlace(state.draft, action.id) };
  }
  if (action.type === 'remove' && isCast(action.section)) {
    return { ...state, draft: withoutCast(state.draft, action.section, action.id) };
  }
  const { section } = action;
  const list = items(state.draft, section);
  const next =
    action.type === 'add'
      ? [...list, { id: action.id, ...BLANK[section], ...NO_LINKS[section] }]
      : action.type === 'remove'
        ? list.filter((item) => item.id !== action.id)
        : list.map((item) =>
            item.id === action.id ? { ...item, [action.field]: action.value } : item,
          );
  return {
    ...state,
    draft: withItems(state.draft, section, next as readonly Item[]),
  };
}
