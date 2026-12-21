import type {
  GeneralField,
  ItemField,
  ItemSection,
} from '../../../application/campaign/dossier/dossierEditor';
import type { DossierTarget } from '../../../application/campaign/dossier/dossierStatus';
import type { Dossier } from '../../../domain/campaign/dossier/Dossier';
import {
  DOSSIER_SECTIONS,
  DOSSIER_TEXT_BOUNDS,
} from '../../../domain/campaign/dossier/parseDossier';

export type FieldSpec<Name extends string = string> = {
  name: Name;
  label: string;
  long?: true;
  secret?: true;
  hint?: string;
  /** Characters at most. */
  max: number;
  required: boolean;
};

export type SectionSpec = {
  key: ItemSection;
  title: string;
  /** What one item is called, and the article that goes with it: "la escena". */
  noun: string;
  /** What an item with no name is called: "Escena sin título". */
  unnamed: string;
  plural: string;
  article: 'el' | 'la';
  add: string;
  none: string;
  /** Items at most. */
  max: number;
  /** Every field of the section is for the game master's eyes only. */
  secret?: true;
  fields: readonly FieldSpec[];
};

type Extras = { long?: true; secret?: true; hint?: string };

const general = (
  name: GeneralField,
  label: string,
  extras: Extras = {},
): FieldSpec<GeneralField> => ({
  name,
  label,
  ...extras,
  max: DOSSIER_TEXT_BOUNDS[name].max,
  required: DOSSIER_TEXT_BOUNDS[name].required,
});

/** A field of a section; the name must be one the items of that section have. */
function field<S extends ItemSection>(
  section: S,
  name: ItemField<S>,
  label: string,
  extras: Extras = {},
): FieldSpec {
  const bounds: Readonly<Record<string, { max: number; required: boolean }>> =
    DOSSIER_SECTIONS[section].fields;
  const { max, required } = bounds[name]!;
  return { name, label, ...extras, max, required };
}

type SectionText = Pick<
  SectionSpec,
  'title' | 'noun' | 'unnamed' | 'plural' | 'article' | 'add' | 'none'
>;

const section = (
  key: ItemSection,
  text: SectionText,
  fields: readonly FieldSpec[],
  secret?: true,
): SectionSpec => ({
  key,
  ...text,
  max: DOSSIER_SECTIONS[key].max,
  fields,
  ...(secret ? { secret } : {}),
});

export const GENERAL_FIELDS: readonly FieldSpec<GeneralField>[] = [
  general('title', 'Título'),
  general('premise', 'Premisa', { long: true, hint: 'De qué va la campaña, en pocas líneas.' }),
  general('hook', 'Gancho', {
    long: true,
    hint: 'Lo que atrae al grupo a la aventura: es lo único que se les cuenta.',
  }),
];

export const SECTIONS: readonly SectionSpec[] = [
  section(
    'scenes',
    {
      title: 'Escenas',
      noun: 'escena',
      unnamed: 'Escena sin título',
      plural: 'escenas',
      article: 'la',
      add: 'Añadir una escena',
      none: 'Aún no hay escenas.',
    },
    [field('scenes', 'title', 'Título'), field('scenes', 'summary', 'Resumen', { long: true })],
  ),
  section(
    'places',
    {
      title: 'Lugares',
      noun: 'lugar',
      unnamed: 'Lugar sin nombre',
      plural: 'lugares',
      article: 'el',
      add: 'Añadir un lugar',
      none: 'Aún no hay lugares.',
    },
    [
      field('places', 'name', 'Nombre'),
      field('places', 'description', 'Descripción', { long: true }),
      field('places', 'secret', 'Secreto del lugar', { long: true, secret: true }),
    ],
  ),
  section(
    'npcs',
    {
      title: 'PNJ',
      noun: 'PNJ',
      unnamed: 'PNJ sin nombre',
      plural: 'PNJ',
      article: 'el',
      add: 'Añadir un PNJ',
      none: 'Aún no hay PNJ.',
    },
    [
      field('npcs', 'name', 'Nombre'),
      field('npcs', 'role', 'Papel'),
      field('npcs', 'personality', 'Personalidad', { long: true }),
      field('npcs', 'goal', 'Objetivo', { long: true }),
      field('npcs', 'secret', 'Secreto del PNJ', { long: true, secret: true }),
    ],
  ),
  section(
    'encounters',
    {
      title: 'Encuentros',
      noun: 'encuentro',
      unnamed: 'Encuentro sin título',
      plural: 'encuentros',
      article: 'el',
      add: 'Añadir un encuentro',
      none: 'Aún no hay encuentros.',
    },
    [
      field('encounters', 'title', 'Título'),
      field('encounters', 'where', 'Notas de lugar'),
      field('encounters', 'foes', 'Notas de enemigos', { long: true }),
      field('encounters', 'notes', 'Notas', { long: true }),
    ],
  ),
  section(
    'treasures',
    {
      title: 'Tesoros',
      noun: 'tesoro',
      unnamed: 'Tesoro sin nombre',
      plural: 'tesoros',
      article: 'el',
      add: 'Añadir un tesoro',
      none: 'Aún no hay tesoros.',
    },
    [
      field('treasures', 'name', 'Nombre'),
      field('treasures', 'where', 'Dónde'),
      field('treasures', 'notes', 'Notas', { long: true }),
    ],
  ),
  section(
    'secrets',
    {
      title: 'Secretos',
      noun: 'secreto',
      unnamed: 'Secreto sin texto',
      plural: 'secretos',
      article: 'el',
      add: 'Añadir un secreto',
      none: 'Aún no hay secretos.',
    },
    [
      field('secrets', 'text', 'Qué se esconde', { long: true }),
      field('secrets', 'revealWhen', 'Cuándo se revela', { long: true }),
    ],
    true,
  ),
];

export const SECRET_MARK = 'Solo el máster';

const PATH = /^(\w+)(?:\[(\d+)\])?(?:\.(\w+))?$/;

/** The id of a general field, or of one field of an item. */
export const fieldId = (name: string, itemId?: string): string =>
  itemId === undefined ? `dossier-${name}` : `dossier-${itemId}-${name}`;

/** What an item is called in its own words: the first of its fields, which is its name. */
export const itemName = (spec: SectionSpec, item: Record<string, unknown>): string =>
  (item[spec.fields[0]!.name] as string).trim();

/** "la escena 2", for a sentence. */
export const itemRef = (spec: SectionSpec, index: number): string =>
  `${spec.article} ${spec.noun} ${index + 1}`;

/** Where `parseDossier` found something wrong, in the page: the section it is in and the field to look at. */
export function locateIssue(
  dossier: Dossier,
  path: string,
): { section: ItemSection | null; itemId: string | null; fieldId: string | null } {
  const [, head, index, name] = PATH.exec(path) ?? [];
  const found = SECTIONS.find((spec) => spec.key === head)?.key ?? null;
  if (found === null) return { section: null, itemId: null, fieldId: head ? fieldId(head) : null };
  const item = index === undefined ? undefined : dossier[found][Number(index)];
  return {
    section: found,
    itemId: item?.id ?? null,
    fieldId: item && name ? fieldId(name, item.id) : null,
  };
}

/** The id of the section's own heading, which the index takes the focus to. */
export const sectionId = (section: ItemSection): string => `dossier-section-${section}`;

/** What to put the focus on for something pending: its field, or the first one of its item. */
export function targetFieldId(target: DossierTarget): string {
  if (target.section === null) return fieldId(target.field!);
  const name =
    target.field ?? SECTIONS.find((spec) => spec.key === target.section)!.fields[0]!.name;
  return fieldId(name, target.itemId!);
}

/** The id of the card of an item, which the jumps open. */
export const cardId = (itemId: string): string => `dossier-card-${itemId}`;
/** The id of the region that an item's card opens. */
export const cardBodyId = (itemId: string): string => `dossier-card-body-${itemId}`;

/** What tells the editor of a place inside a scene from the same place in its own section. */
export const sceneKey = (sceneId: string, placeId: string): string => `${sceneId}-${placeId}`;
