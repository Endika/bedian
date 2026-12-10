import type { AlwaysPreparedSpells } from '../../../domain/rules/RuleProfile.ts';
import type { ClassFixes } from './fixes.ts';

type Table = ClassFixes['subclassSpells'];

export interface SpellIds {
  /** Every spell of the data. */
  readonly all: ReadonlySet<string>;
  /** The spells the profile has. */
  readonly kept: ReadonlySet<string>;
}

/**
 * The always-prepared spells of a subclass. A row with only spells above the level cap is left
 * out; a row with some of both is an error, as it could not be given whole.
 */
export function mapAlwaysPrepared(
  subclassId: string,
  spells: SpellIds,
  table: Table,
): AlwaysPreparedSpells[] {
  return (table[subclassId] ?? []).filter((row) => {
    const unknown = row.spellIds.find((id) => !spells.all.has(id));
    if (unknown !== undefined) {
      throw new Error(`Subclass "${subclassId}" has the unknown spell "${unknown}"`);
    }
    const kept = row.spellIds.filter((id) => spells.kept.has(id));
    if (kept.length > 0 && kept.length < row.spellIds.length) {
      throw new Error(
        `Subclass "${subclassId}" has spells of level ${row.level} on both sides of the cap`,
      );
    }
    return kept.length > 0;
  });
}

/** Subclasses of the table the data no longer has: the data changed. */
export function assertSubclassSpellsUsed(subclassIds: ReadonlySet<string>, table: Table): void {
  for (const id of Object.keys(table)) {
    if (!subclassIds.has(id)) {
      throw new Error(`The spells of subclass "${id}" match no subclass`);
    }
  }
}
