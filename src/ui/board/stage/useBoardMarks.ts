import { useMemo } from 'preact/hooks';
import type { ViewAnswer } from '../../../application/board/BoardGateway';
import { barMarks, barsSummary } from '../../../application/board/table/barMarks';
import { conditionMarks, conditionsSummary } from '../../../application/board/table/conditionMarks';
import { hpMarks, hpSummary } from '../../../application/board/table/hitPointBars';
import { GM_VIEWER } from '../../../application/board/table/viewpoints';
import type { CombatView } from '../../../application/combat/CombatGateway';
import { inTurnIds } from '../../../application/combat/turnOfCombat';
import type { BarColors } from '../../../domain/campaign/barColors';
import { type Blows, useHeldHitPoints } from '../useHeldHitPoints';

type Options = {
  view: ViewAnswer;
  viewer: string;
  barColors: BarColors;
  combat: CombatView | null;
  blows: Blows | undefined;
};

/** What is drawn on the tokens: their hit points, bars and conditions, and the ring of the ones in turn. */
export function useBoardMarks({ view: { tokens }, viewer, barColors, combat, blows }: Options) {
  const whole = viewer === GM_VIEWER;
  const marks = useMemo(() => hpMarks(tokens, whole), [tokens, whole]);
  const hp = useHeldHitPoints(marks, blows);
  const bars = useMemo(
    () => barMarks(tokens, barColors, new Set(marks.map(({ id }) => id))),
    [tokens, barColors, marks],
  );
  const conditions = useMemo(() => conditionMarks(tokens), [tokens]);
  const inTurn = useMemo(() => {
    const ids = inTurnIds(combat);
    return tokens.filter((token) => ids.includes(token.id));
  }, [tokens, combat]);
  return {
    hp,
    bars,
    conditions,
    inTurn,
    /** The same in words, for the screen reader. */
    summary: [hpSummary(marks), barsSummary(bars, tokens), conditionsSummary(conditions)],
  };
}
