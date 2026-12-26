// Generated from src/application/character/wizard/preview.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Character } from '../../../domain/character/Character.ts';
import type { DerivedStats } from '../../../domain/character/DerivedStats.ts';
import { deriveStats } from '../../../domain/character/deriveStats.ts';
import { attempt } from '../../../domain/mechanics/srd/attempt.ts';
import type { RuleProfile } from '../../../domain/rules/RuleProfile.ts';
import { buildCharacter } from './build.ts';
import type { WizardDraft } from './draft.ts';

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
