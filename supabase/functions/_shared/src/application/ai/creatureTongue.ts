// Generated from src/application/ai/creatureTongue.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import type { Monster } from '../../domain/rules/RuleProfile.ts';
import { formatChallengeRating } from '../compendium/format.ts';

/** The bestiary creature a token was made from, or null for a generic token or one of an unknown creature. */
const creatureOf = (token: BoardToken, monsters: readonly Monster[]): Monster | null =>
  monsters.find(({ id }) => id === token.monsterId) ?? null;

/** What a creature understands, and whether it can say it. */
export interface CreatureTongue {
  readonly languageIds: readonly string[];
  readonly speaks: boolean;
}

const MUTE_REMARK = 'no puede hablar';

export const tongueOfCreature = ({ languages }: Monster): CreatureTongue => ({
  languageIds: languages.languageIds,
  speaks: languages.languageIds.length > 0 && !languages.description.includes(MUTE_REMARK),
});

/** The tongue of the creature of a token, or null when it has none known: such a token may speak. */
export const tongueOf = (
  token: BoardToken,
  monsters: readonly Monster[],
): CreatureTongue | null => {
  const monster = creatureOf(token, monsters);
  return monster ? tongueOfCreature(monster) : null;
};

/** Whether the creature of a token can speak, or null when it is no known creature. */
export const speaksOf = (token: BoardToken, monsters: readonly Monster[]): boolean | null =>
  tongueOf(token, monsters)?.speaks ?? null;

const describeLanguages = ({ languageIds, speaks }: CreatureTongue): string => {
  if (languageIds.length === 0) return 'none';
  const known = languageIds.join(', ');
  return speaks ? known : `understands ${known}, cannot speak`;
};

const describeCreature = (monster: Monster): string =>
  `, ${monster.name}, CR ${formatChallengeRating(monster.challenge.rating)}, languages: ${describeLanguages(tongueOfCreature(monster))}`;

export const creatureNote = (token: BoardToken, monsters: readonly Monster[]): string => {
  const monster = creatureOf(token, monsters);
  return monster ? describeCreature(monster) : '';
};
