import type { SheetModel } from '../../../../application/character/sheet/sheetModel';
import type { Character } from '../../../../domain/character/Character';
import type { RuleProfile } from '../../../../domain/rules/RuleProfile';

export type Change = (edit: (character: Character) => Character) => void;

export interface BlockProps {
  readonly model: SheetModel;
  readonly character: Character;
  readonly profile: RuleProfile;
  readonly change: Change;
}
