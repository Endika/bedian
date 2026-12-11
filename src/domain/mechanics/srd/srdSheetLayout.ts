import type { DerivedStats } from '../../character/DerivedStats';
import type { SheetBlockId, SheetLayout } from '../SheetLayout';
import { srdSheetFacts } from './srdSheetFacts';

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
