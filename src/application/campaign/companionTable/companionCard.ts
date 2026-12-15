import { COMPANION_PERSONALITY_FIELDS } from '../../../domain/character/companionPersonality';
import type { RuleProfile } from '../../../domain/rules/RuleProfile';
import { buildSheet } from '../../character/sheet/sheetModel';
import type { GeneratedCompanion } from '../companion/CompanionWriter';

const LABELS = {
  traits: 'Rasgos',
  ideals: 'Ideales',
  bonds: 'Vínculos',
  flaws: 'Defectos',
  fears: 'Miedos',
  groupLine: 'Con el grupo',
} as const;

export type CompanionCard = {
  name: string;
  /** "Clériga · Enana · Acólita". */
  line: string;
  level: number;
  maxHitPoints: number;
  armorClass: number;
  abilities: readonly { abbreviation: string; score: number; modifier: string }[];
  personality: readonly { label: string; text: string }[];
};

/** What the game master reads of a drafted companion before accepting it; the profile works out its numbers. */
export function companionCard(
  { character, personality }: GeneratedCompanion,
  profile: RuleProfile,
): CompanionCard {
  const sheet = buildSheet(character, profile);
  return {
    name: character.name,
    line: sheet.identity.line,
    level: sheet.identity.level,
    maxHitPoints: sheet.combat.maxHitPoints,
    armorClass: sheet.combat.armorClass,
    abilities: sheet.abilities,
    personality: COMPANION_PERSONALITY_FIELDS.map((field) => ({
      label: LABELS[field],
      text: personality[field],
    })),
  };
}
