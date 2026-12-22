import type { SheetModel } from '../../../../application/character/sheet/sheetModel';
import type { Character } from '../../../../domain/character/Character';
import type { HomebrewOrigin } from '../../../../domain/character/Homebrew';
import type { RuleProfile } from '../../../../domain/rules/RuleProfile';
import type { Gifts } from './useGifts';

export type Change = (edit: (character: Character) => Character) => void;

export interface BlockProps {
  readonly model: SheetModel;
  readonly character: Character;
  readonly profile: RuleProfile;
  readonly change: Change;
  /** Where what is made up on this sheet comes from. */
  readonly origin: HomebrewOrigin;
  readonly gifts: Gifts;
}
