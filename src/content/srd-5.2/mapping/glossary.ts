export interface Named {
  readonly name: string;
}

export interface Described extends Named {
  readonly description: string;
}

export interface Glossary {
  readonly abilities: Readonly<Record<string, Named & { readonly abbreviation: string }>>;
  readonly skills: Readonly<Record<string, Named>>;
  readonly languages: Readonly<Record<string, Named>>;
  readonly currencies: Readonly<Record<string, Named & { readonly abbreviation: string }>>;
  readonly species: Readonly<Record<string, Named>>;
  readonly traits: Readonly<Record<string, Described>>;
  readonly lineages: Readonly<Record<string, Described>>;
  readonly backgrounds: Readonly<Record<string, Named>>;
  readonly feats: Readonly<Record<string, Described>>;
  readonly items: Readonly<Record<string, Named>>;
  readonly itemCategories: Readonly<Record<string, Named>>;
  readonly itemNotes: Readonly<Record<string, Named>>;
  readonly weaponProperties: Readonly<Record<string, Described>>;
  readonly weaponMasteries: Readonly<Record<string, Described>>;
}

export class MissingTranslationError extends Error {
  constructor(group: string, id: string) {
    super(`The Spanish glossary has no "${group}" entry for "${id}"`);
    this.name = 'MissingTranslationError';
  }
}

export function translate<G extends keyof Glossary>(
  glossary: Glossary,
  group: G,
  id: string,
): Glossary[G][string] {
  const entry = Object.hasOwn(glossary[group], id) ? glossary[group][id] : undefined;
  if (entry === undefined) {
    throw new MissingTranslationError(group, id);
  }
  return entry as Glossary[G][string];
}
