// Generated from src/application/compendium/categories.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
export type CategoryId =
  | 'spells'
  | 'monsters'
  | 'magic-items'
  | 'equipment'
  | 'classes'
  | 'species'
  | 'backgrounds'
  | 'feats'
  | 'rules';

interface Definition {
  readonly slug: string;
  readonly title: string;
  readonly lead: string;
}

export interface Category extends Definition {
  readonly id: CategoryId;
}

const DEFINITIONS: Readonly<Record<CategoryId, Definition>> = {
  spells: {
    slug: 'conjuros',
    title: 'Conjuros',
    lead: 'Trucos y conjuros de los nueve niveles, con sus clases, componentes y mejoras.',
  },
  monsters: {
    slug: 'bestiario',
    title: 'Bestiario',
    lead: 'Monstruos y animales con su ficha completa de estadísticas.',
  },
  'magic-items': {
    slug: 'objetos-magicos',
    title: 'Objetos mágicos',
    lead: 'Armas, armaduras, pociones, anillos y maravillas, con su rareza y sintonización.',
  },
  equipment: {
    slug: 'equipo',
    title: 'Equipo',
    lead: 'Armas, armaduras, herramientas, equipo de aventureros y venenos.',
  },
  classes: {
    slug: 'clases',
    title: 'Clases',
    lead: 'Las doce clases con su tabla de nivel 1 a 20, rasgos y subclases.',
  },
  species: {
    slug: 'especies',
    title: 'Especies',
    lead: 'Los linajes para tu personaje y los rasgos que otorgan.',
  },
  backgrounds: {
    slug: 'trasfondos',
    title: 'Trasfondos',
    lead: 'Lo que hacías antes de aventurarte: competencias, dote y equipo.',
  },
  feats: {
    slug: 'dotes',
    title: 'Dotes',
    lead: 'Dotes de origen, generales, de estilo de combate y dones épicos.',
  },
  rules: {
    slug: 'reglas',
    title: 'Reglas',
    lead: 'El glosario de reglas y los capítulos del documento de referencia.',
  },
};

export const CATEGORIES: readonly Category[] = (Object.keys(DEFINITIONS) as CategoryId[]).map(
  (id) => ({ id, ...DEFINITIONS[id] }),
);

export function categoryBySlug(slug: string): Category | undefined {
  return CATEGORIES.find((category) => category.slug === slug);
}

export function compendiumPath(...segments: string[]): string {
  return ['/compendio', ...segments].join('/');
}

export function categoryPath(category: CategoryId): string {
  return compendiumPath(DEFINITIONS[category].slug);
}

export function pathFor(category: CategoryId, id: string): string {
  return compendiumPath(DEFINITIONS[category].slug, id);
}

export function categoryCrumb(category: CategoryId): { label: string; path: string } {
  return { label: DEFINITIONS[category].title, path: categoryPath(category) };
}

export const SECTION_SLUG = 'capitulos';
