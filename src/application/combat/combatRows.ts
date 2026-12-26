import type { BoardToken } from '../../domain/board/BoardToken';
import type { HpState } from '../../domain/board/hitPoints';
import { type Badge, badgesOfToken } from '../board/table/conditionLabels';
import { barFill, HP_STATE_LABELS, hpMarks } from '../board/table/hitPointBars';
import { portraitInitial } from '../gamelog/chatLines';
import type { CombatEntry, CombatView } from './CombatGateway';
import { entryName } from './combatTexts';

/** Hit points and conditions only for a single creature. */
export type CombatRow = {
  entry: CombatEntry;
  name: string;
  initial: string;
  portraitAssetId: string | null;
  defaultPortrait: string | null;
  tokenId: string | null;
  hp: { state: HpState; word: string; numbers: string | null; fill: number | null } | null;
  badges: readonly Badge[];
};

/**
 * Hit points, conditions and portrait come from the board tokens, already filtered by the server;
 * `whole` is the game master view, with everyone's numbers.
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
