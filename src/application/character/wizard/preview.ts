import type { Character } from '../../../domain/character/Character';
import type { DerivedStats } from '../../../domain/character/DerivedStats';
import { deriveStats } from '../../../domain/character/deriveStats';
import { attempt } from '../../../domain/mechanics/srd/attempt';
import type { RuleProfile } from '../../../domain/rules/RuleProfile';
import { buildCharacter } from './build';
import type { WizardDraft } from './draft';

export interface Preview {
  readonly character: Character | null;
  readonly stats: DerivedStats | null;
}

export function previewDraft(draft: WizardDraft, profile: RuleProfile): Preview {
  const character = buildCharacter(draft, profile);
  return {
    character,
    stats: character === null ? null : attempt(() => deriveStats(character, profile)).value,
  };
}
