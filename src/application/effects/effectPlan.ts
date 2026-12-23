import { SAVED_WORD } from './effectWords';
import { planArea } from './plan/area';
import { planAttack } from './plan/attack';
import type { Frame, Options, Plan } from './plan/Plan';
import { centre, found } from './plan/sight';
import { timingOf } from './plan/timing';
import type { FallScene, HealScene, Scene, ShieldScene } from './scenes';

function planAt(
  scene: HealScene | ShieldScene | FallScene,
  frame: Frame,
  options: Options,
): Plan | null {
  const placed = found(frame, scene.who);
  if (placed === null) return null;
  const timing = timingOf(options, 0);
  const at = centre(placed);
  switch (scene.kind) {
    case 'heal':
      return { ...timing, kind: 'heal', at, amount: scene.amount };
    case 'shield':
      return { ...timing, kind: 'shield', at, words: SAVED_WORD };
    case 'fall':
      return { ...timing, kind: 'fall', at, size: placed.size };
  }
}

/**
 * What to draw of a scene given what the person has in view now: a creature that is not among the
 * tokens drawn does not count as seen, and no flight is drawn across fog. Null when nobody of the
 * scene is in view, and when the scene was told from the other place (the game master's lines to the
 * group, or the group's to the game master) than the one the board is looking from.
 */
export function planScene(scene: Scene, frame: Frame, options: Options): Plan | null {
  if (scene.truth !== frame.whole) return null;
  switch (scene.kind) {
    case 'attack':
      return planAttack(scene, frame, options);
    case 'area':
      return planArea(scene, frame, options);
    default:
      return planAt(scene, frame, options);
  }
}
