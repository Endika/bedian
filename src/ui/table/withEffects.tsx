import type { BoardOverlay } from '../board/BoardStage';
import { EffectLayer } from '../board/EffectLayer';
import type { SceneSource } from './useCombatScenes';

/** What goes over the board: `over`, such as the die, and the arrows and blows of the fight. */
export const withEffects =
  (over: BoardOverlay, source: SceneSource): BoardOverlay =>
  (tokens, frame, portraits) => (
    <>
      {over(tokens, frame, portraits)}
      <EffectLayer frame={frame} {...source} />
    </>
  );
