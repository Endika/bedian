import type { RuleSection } from '../../domain/rules/RuleProfile';
import type { RuleBook } from './CompendiumRepository';
import { compendiumPath, pathFor, SECTION_SLUG } from './categories';

export interface RuleLink {
  readonly name: string;
  readonly path: string;
}

/** The entries a rule points to; an id that is no entry is skipped. */
export function seeAlsoLinks(book: RuleBook, ids: readonly string[]): RuleLink[] {
  return ids.flatMap((id) => {
    const entry = book.entries.find((candidate) => candidate.id === id);
    return entry ? [{ name: entry.name, path: pathFor('rules', id) }] : [];
  });
}

export function sectionPath(id: string): string {
  return compendiumPath(SECTION_SLUG, id);
}

/** The parts a section sits in, from the chapter down to its parent. */
export function sectionAncestors(
  sections: readonly RuleSection[],
  section: RuleSection,
): RuleLink[] {
  const parent = sections.find((candidate) => candidate.id === section.parentId);
  return parent
    ? [...sectionAncestors(sections, parent), { name: parent.name, path: sectionPath(parent.id) }]
    : [];
}

export function sectionChildren(sections: readonly RuleSection[], id: string): RuleLink[] {
  return sections
    .filter((section) => section.parentId === id)
    .map((section) => ({ name: section.name, path: sectionPath(section.id) }));
}
