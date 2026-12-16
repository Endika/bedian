import type { Dossier } from '../../../domain/campaign/dossier/Dossier';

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
type LinkField = 'placeIds' | 'mapId' | 'placeId' | 'foeList';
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

export type EditorAction =
  | { type: 'edit-general'; field: GeneralField; value: string }
  | { [S in ItemSection]: ItemAction<S> }[ItemSection]
  | { type: 'restore'; dossier: Dossier }
  | { type: 'saved'; dossier: Dossier };

type Item = { id: string } & Record<string, unknown>;

const BLANK = {
  scenes: { title: '', summary: '' },
  places: { name: '', description: '', secret: '' },
  npcs: { name: '', role: '', personality: '', goal: '', secret: '' },
  encounters: { title: '', where: '', foes: '', notes: '' },
  treasures: { name: '', where: '', notes: '' },
  secrets: { text: '', revealWhen: '' },
} as const satisfies { [S in ItemSection]: Record<ItemField<S>, ''> };

/** What the links of a new item hold; the editor only types text, so the links are kept as they are. */
export const NO_LINKS = {
  scenes: { placeIds: [] },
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
  if (action.type === 'move') return moved(state, action.section, action.id, action.by);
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
