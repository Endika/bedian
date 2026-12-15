// Generated from src/application/compendium/spellLinks.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { normalizeText } from './normalize.ts';

export type Segment = { readonly text: string; readonly spellId?: string };

const LIST_SEPARATOR = ', ';

/**
 * Finds the spells named in a line such as "1/día cada uno: bola de fuego, volar", the way the
 * stat blocks list them, so each can link to its page. Text that names no spell stays as it is.
 */
export function createSpellLinker(
  spells: readonly { readonly id: string; readonly name: string }[],
): (line: string) => Segment[] {
  const idByName = new Map(spells.map((spell) => [normalizeText(spell.name), spell.id]));
  return (line) => {
    const colon = line.indexOf(': ');
    if (colon < 0) return [{ text: line }];
    const segments: Segment[] = [{ text: line.slice(0, colon + 2) }];
    const names = line.slice(colon + 2).split(LIST_SEPARATOR);
    names.forEach((entry, index) => {
      if (index > 0) segments.push({ text: LIST_SEPARATOR });
      const name = entry.split(' (')[0] as string;
      const spellId = idByName.get(normalizeText(name));
      if (spellId === undefined) segments.push({ text: entry });
      else segments.push({ text: name, spellId }, { text: entry.slice(name.length) });
    });
    return segments;
  };
}

const SPELLCASTING_ENTRY = 'Lanzamiento de conjuros';

/** Whether a trait or action of a monster lists spells by name. */
export function listsSpells(entryName: string): boolean {
  return entryName === SPELLCASTING_ENTRY;
}
