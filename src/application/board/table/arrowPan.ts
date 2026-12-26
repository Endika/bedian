export const PAN_STEP = 64;

/** The arrow says where to look, so the map goes the other way. */
export function arrowPan(key: string): { dx: number; dy: number } | null {
  switch (key) {
    case 'ArrowLeft':
      return { dx: PAN_STEP, dy: 0 };
    case 'ArrowRight':
      return { dx: -PAN_STEP, dy: 0 };
    case 'ArrowUp':
      return { dx: 0, dy: PAN_STEP };
    case 'ArrowDown':
      return { dx: 0, dy: -PAN_STEP };
    default:
      return null;
  }
}
