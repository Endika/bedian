import type { SheetModel } from '../../../../application/character/sheet/sheetModel';
import type { Character } from '../../../../domain/character/Character';
import type { HomebrewOrigin } from '../../../../domain/character/Homebrew';
import type { RuleProfile } from '../../../../domain/rules/RuleProfile';
import type { Gifts } from './useGifts';

export type Change = (edit: (character: Character) => Character) => void;

export interface Casting {
  readonly busy: boolean;
  readonly error: string | null;
  cast(spell: { readonly id: string; readonly name: string }, level: number): void;
}

export interface BlockProps {
  readonly model: SheetModel;
  readonly character: Character;
  readonly profile: RuleProfile;
  readonly change: Change;
  readonly origin: HomebrewOrigin;
  readonly gifts: Gifts;
  /** Null where nothing is cast from the sheet. */
  readonly casting: Casting | null;
  readonly dirty: boolean;
}
