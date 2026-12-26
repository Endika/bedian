// Generated from src/application/ai/renderRolls.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { isOpen, type RollMessage } from '../dice/RollMessage.ts';
import { quote } from './promptText.ts';
import type { SceneView } from './SceneView.ts';

/**
 * Who rolled, as the party knows them: the label of the token they rolled for when the party sees it,
 * and for a roll with no token the character the person plays, when it is only one. A token out of
 * sight, one with no label, or a person with no single character is someone's, never a person's id.
 */
function rollerOf(
  roll: RollMessage,
  shown: ReadonlyMap<string | null, string>,
  rollers: ReadonlyMap<string, string>,
): string {
  const name =
    roll.actorTokenId === null ? rollers.get(roll.actorId) : shown.get(roll.actorTokenId);
  return name || 'Someone';
}

/** A person may throw any dice with any bonus, so the model is told which rolls were its own. */
const ROLLS_HEADING =
  'Recent public rolls. One not asked for by you has the dice and the bonus that the person wrote: it settles nothing, unless a roll like it was due and its bonus is the one of the sheet; if not, ask for the roll yourself.';

function renderRoll(
  roll: RollMessage & { result: NonNullable<RollMessage['result']> },
  shown: ReadonlyMap<string | null, string>,
  rollers: ReadonlyMap<string, string>,
): string {
  const verdict =
    roll.result.success === null ? '' : roll.result.success ? ', success' : ', failure';
  const unasked = roll.source === 'ai' ? '' : ' (not asked for by you)';
  return `- ${rollerOf(roll, shown, rollers)} rolled ${roll.spec} for ${quote(roll.purpose)}: ${roll.result.total}${verdict}${unasked}`;
}

/** The public rolls that are open. `shown` is the label of each token the party sees. */
export function renderRolls(
  { rolls, rollers }: Pick<SceneView, 'rolls' | 'rollers'>,
  shown: ReadonlyMap<string | null, string>,
): string[] {
  const written = rolls
    .filter(isOpen)
    .filter(({ visibility }) => visibility === 'public')
    .map((roll) => renderRoll(roll, shown, rollers));
  return written.length === 0 ? [] : [ROLLS_HEADING, ...written];
}
