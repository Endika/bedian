import type { BoardToken } from '../../domain/board/BoardToken';
import type { HpState } from '../../domain/board/hitPoints';
import { type Badge, badgesOfToken } from '../board/table/conditionLabels';
import { barFill, HP_STATE_LABELS, hpMarks } from '../board/table/hitPointBars';
import { portraitInitial } from '../gamelog/chatLines';
import type { CombatEntry, CombatView } from './CombatGateway';
import { entryName } from './combatTexts';

/** How much of a slot the viewer is told: the hit points and the conditions of its creature when it is one, as they differ among several. */
export type CombatRow = {
  entry: CombatEntry;
  name: string;
  /** The letter in place of a portrait: a question mark for a slot the viewer does not see. */
  initial: string;
  portraitAssetId: string | null;
  defaultPortrait: string | null;
  /** The token of the slot that the viewer's board shows, which tells the rest. */
  tokenId: string | null;
  hp: { state: HpState; word: string; numbers: string | null; fill: number | null } | null;
  badges: readonly Badge[];
};

/**
 * The rows of the order for the viewer. What the combat does not carry (hit points, conditions, portrait) is read
 * from the tokens of the board the viewer is looking at, which the server already filtered for them; `whole` is
 * whether they look as the game master, who reads the numbers of everyone.
 */
export function combatRows(
  combat: CombatView,
  tokens: readonly BoardToken[],
  whole: boolean,
): CombatRow[] {
  const marks = new Map(hpMarks(tokens, whole).map((mark) => [mark.id, mark]));
  return combat.entries.map((entry) => {
    const token = entry.tokenIds.map((id) => tokens.find((one) => one.id === id)).find(Boolean);
    const alone = entry.count === 1 ? token : undefined;
    const mark = alone && marks.get(alone.id);
    const name = entryName(entry);
    return {
      entry,
      name,
      initial: entry.label === null ? '?' : portraitInitial(name),
      portraitAssetId: token?.portraitAssetId ?? null,
      defaultPortrait: token?.defaultPortrait ?? null,
      tokenId: token?.id ?? null,
      hp: mark
        ? {
            state: mark.state,
            word: HP_STATE_LABELS[mark.state],
            numbers: mark.numbers && `${mark.numbers.current}/${mark.numbers.max} PG`,
            fill: mark.numbers && barFill(mark.numbers),
          }
        : null,
      badges: alone === undefined ? [] : badgesOfToken(alone),
    };
  });
}
