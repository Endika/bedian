// Generated from src/domain/mechanics/srd/srdSheetLayout.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { DerivedStats } from '../../character/DerivedStats.ts';
import type { SheetBlockId, SheetLayout } from '../SheetLayout.ts';
import { srdSheetFacts } from './srdSheetFacts.ts';

const hasSpells = ({
  spellcasting,
  pactMagic,
  innateSpellcasting,
  featSpellcasting,
}: DerivedStats): boolean =>
  spellcasting.length > 0 ||
  pactMagic !== null ||
  innateSpellcasting !== null ||
  featSpellcasting.length > 0;

/** The sheet of the SRD 5.2: the six scores first, then the numbers of play, then what the character is and carries. */
export const srdSheetLayout: SheetLayout = {
  blocks(stats: DerivedStats): readonly SheetBlockId[] {
    const spells: SheetBlockId[] = hasSpells(stats) ? ['spells'] : [];
    return [
      'abilities',
      'combat',
      'saves',
      'skills',
      'features',
      'proficiencies',
      'equipment',
      ...spells,
      'personality',
    ];
  },
  facts: srdSheetFacts,
};
