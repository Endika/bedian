import type { AlwaysPreparedSpells } from '../../../domain/rules/RuleProfile.ts';
import type { ClassFixes } from './fixes.ts';

type Table = ClassFixes['subclassSpells'];

export function mapAlwaysPrepared(
  subclassId: string,
  spellIds: ReadonlySet<string>,
  table: Table,
): readonly AlwaysPreparedSpells[] {
  const rows = table[subclassId] ?? [];
  for (const row of rows) {
    const unknown = row.spellIds.find((id) => !spellIds.has(id));
    if (unknown !== undefined) {
      throw new Error(`Subclass "${subclassId}" has the unknown spell "${unknown}"`);
    }
  }
  return rows;
}

/** Throws when the data no longer has a subclass of the table. */
export function assertSubclassSpellsUsed(subclassIds: ReadonlySet<string>, table: Table): void {
  for (const id of Object.keys(table)) {
    if (!subclassIds.has(id)) {
      throw new Error(`The spells of subclass "${id}" match no subclass`);
    }
  }
}
