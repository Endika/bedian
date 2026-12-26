import type { BoardOverlay } from '../board/boardFrame';
import { EffectLayer } from '../board/EffectLayer';
import type { SceneSource } from './useCombatScenes';

export const withEffects =
  (over: BoardOverlay, source: SceneSource): BoardOverlay =>
  (tokens, frame, portraits) => (
    <>
      {over(tokens, frame, portraits)}
      <EffectLayer frame={frame} {...source} />
    </>
  );
