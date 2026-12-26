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
  /** In characters. */
  max: number;
  required: boolean;
};

export type SectionSpec = {
  key: ItemSection;
  title: string;
  /** The noun of one item and its article, as in "la escena". */
  noun: string;
  unnamed: string;
  plural: string;
  article: 'el' | 'la';
  add: string;
  none: string;
  /** In items. */
  max: number;
  /** Every field of the section is for the game master only. */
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

export const fieldId = (name: string, itemId?: string): string =>
  itemId === undefined ? `dossier-${name}` : `dossier-${itemId}-${name}`;

export const itemName = (spec: SectionSpec, item: Record<string, unknown>): string =>
  (item[spec.fields[0]!.name] as string).trim();

/** "la escena 2", for a sentence. */
export const itemRef = (spec: SectionSpec, index: number): string =>
  `${spec.article} ${spec.noun} ${index + 1}`;

export const sectionId = (section: ItemSection): string => `dossier-section-${section}`;

/** A field id, or that of the first field of its item. */
export function targetFieldId(target: DossierTarget): string {
  if (target.section === null) return fieldId(target.field!);
  const name =
    target.field ?? SECTIONS.find((spec) => spec.key === target.section)!.fields[0]!.name;
  return fieldId(name, target.itemId!);
}

export const cardId = (itemId: string): string => `dossier-card-${itemId}`;
export const cardBodyId = (itemId: string): string => `dossier-card-body-${itemId}`;

export const sceneKey = (sceneId: string, placeId: string): string => `${sceneId}-${placeId}`;

/** Null when the dossier no longer has it. */
export function placeEditorCard(
  { scenes, places }: Dossier,
  key: string,
): { section: 'scenes' | 'places'; id: string; placeId: string } | null {
  for (const { id } of places) {
    if (id === key) return { section: 'places', id, placeId: id };
    const scene = scenes.find(
      ({ id: sceneId, placeIds }) => placeIds.includes(id) && sceneKey(sceneId, id) === key,
    );
    if (scene) return { section: 'scenes', id: scene.id, placeId: id };
  }
  return null;
}
