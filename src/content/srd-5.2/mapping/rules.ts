import type { RuleEntry, RuleSection } from '../../../domain/rules/RuleProfile.ts';
import { CONDITION_IDS } from './creatures.ts';
import type { RuleSectionFix } from './fixes.ts';
import { type Glossary, translate } from './glossary.ts';

const CROSS_REFERENCE = 'Consulta también';
const CONDITION_TAG = 'condition';

/** The reference to a chapter or a part of one, which is no entry of the glossary. */
const CHAPTER_REFERENCE = /el (?:capítulo|apartado) “[^”]*”(?: \([^)]*\))?/g;
const QUOTED_NAME = /“([^“”]+)/g;
const TRAILING_SEPARATORS = /[,\s]+$/;

/**
 * The names a text points to in order of appearance: the lines that are one alone (the lists of
 * the glossary) and the quoted names after "Consulta también". The chapters and parts of a chapter
 * that the same sentence points to are not entries.
 */
function referencedNames(description: string): string[] {
  const referenced: string[] = [];
  for (const line of description.split('\n')) {
    referenced.push(line);
    const sentence = line.split(CROSS_REFERENCE)[1];
    if (sentence !== undefined) {
      for (const match of sentence.replace(CHAPTER_REFERENCE, '').matchAll(QUOTED_NAME)) {
        referenced.push((match[1] as string).replace(TRAILING_SEPARATORS, ''));
      }
    }
  }
  return referenced;
}

/** The ids of the entries a text points to, once each and never its own. */
export function linkedIds(
  ownId: string,
  description: string,
  idsByName: ReadonlyMap<string, string>,
): string[] {
  const ids = referencedNames(description)
    .map((name) => idsByName.get(name))
    .filter((id): id is string => id !== undefined && id !== ownId);
  return [...new Set(ids)];
}

/**
 * The entries of the rules glossary in the order of the Spanish alphabet. The aliases are names
 * the texts use for an entry that the glossary names otherwise, such as an abbreviation.
 */
export function mapRuleEntries(
  glossary: Glossary,
  aliases: Readonly<Record<string, string>>,
): RuleEntry[] {
  const texts = Object.entries(glossary.rules);
  const idsByName = new Map([
    ...texts.map(([id, { name }]): [string, string] => [name, id]),
    ...Object.entries(aliases),
  ]);
  return texts
    .map(([id, { name, tag, description }]) => ({
      id,
      name,
      tag,
      seeAlso: linkedIds(id, description, idsByName),
      description,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'es'));
}

/** The parts of the core rules chapter, in the order of the chapter. */
export function mapRuleSections(
  glossary: Glossary,
  fixes: readonly RuleSectionFix[],
): RuleSection[] {
  return fixes.map(({ id, parentId, sidebar }) => ({
    id,
    parentId,
    sidebar: sidebar === true,
    ...translate(glossary, 'ruleSections', id),
  }));
}

/** Refuses what the glossary of rules could not tell apart or no longer needs: the data changed. */
export function assertRuleTextsUsed(
  glossary: Glossary,
  sections: readonly RuleSectionFix[],
  aliases: Readonly<Record<string, string>>,
): void {
  const texts = Object.entries(glossary.rules);
  const names = new Set<string>();
  for (const [id, { name, tag }] of texts) {
    if (names.has(name)) {
      throw new Error(`The Spanish name "${name}" of the rule "${id}" is not unique`);
    }
    names.add(name);
    if (tag !== null && !Object.hasOwn(glossary.rules, tag)) {
      throw new Error(`The rule "${id}" has the tag "${tag}", which matches no rule`);
    }
    if (tag === CONDITION_TAG && !(CONDITION_IDS as readonly string[]).includes(id)) {
      throw new Error(`The rule "${id}" is a condition that matches no condition`);
    }
  }
  for (const id of CONDITION_IDS) {
    if (translate(glossary, 'rules', id).tag !== CONDITION_TAG) {
      throw new Error(`The rule of the condition "${id}" has no condition tag`);
    }
  }
  const referenced = new Set(texts.flatMap(([, { description }]) => referencedNames(description)));
  for (const [alias, id] of Object.entries(aliases)) {
    if (names.has(alias)) {
      throw new Error(`The alias "${alias}" is the name of a rule`);
    }
    if (!Object.hasOwn(glossary.rules, id)) {
      throw new Error(`The alias "${alias}" points to "${id}", which matches no rule`);
    }
    if (!referenced.has(alias)) {
      throw new Error(`The alias "${alias}" is not used by any text`);
    }
  }
  const seen = new Set<string>();
  for (const { id, parentId } of sections) {
    if (seen.has(id)) {
      throw new Error(`The rule section "${id}" is listed twice`);
    }
    if (parentId !== null && !seen.has(parentId)) {
      throw new Error(`The rule section "${id}" comes before its parent "${parentId}"`);
    }
    seen.add(id);
  }
  for (const id of Object.keys(glossary.ruleSections)) {
    if (!seen.has(id)) {
      throw new Error(`The Spanish text of the rule section "${id}" matches no section`);
    }
  }
}
