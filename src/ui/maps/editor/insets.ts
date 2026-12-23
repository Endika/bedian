import { type Inset, NO_INSET } from '../../../application/board/editor/viewport';

const rectOf = (stage: HTMLElement, selector: string): DOMRect =>
  (stage.querySelector(selector) as HTMLElement).getBoundingClientRect();

/**
 * The room the chrome takes over the plan: the top bar across the top; the tool rail down the left
 * side or, on a phone, along the bottom; and the status line, when it shows, along the bottom.
 */
export function chromeInset(stage: HTMLElement): Inset {
  const box = stage.getBoundingClientRect();
  const bar = rectOf(stage, '.map-topbar');
  const rail = rectOf(stage, '.map-rail');
  const status = rectOf(stage, '.map-status');
  const across = rail.width > rail.height;
  return {
    top: bar.bottom - box.top,
    right: 0,
    bottom: Math.max(
      across ? box.bottom - rail.top : 0,
      status.height > 0 ? box.bottom - status.top : 0,
    ),
    left: across ? 0 : rail.right - box.left,
  };
}

/** The room the inspector takes, when it is open: down the right side or, as a sheet, along the bottom. */
export function inspectorInset(stage: HTMLElement): Inset {
  const box = stage.getBoundingClientRect();
  const inspector = rectOf(stage, '.inspector');
  if (!(inspector.width > 0)) return NO_INSET;
  const sheet = inspector.width > box.width / 2;
  return {
    top: 0,
    right: sheet ? 0 : box.right - inspector.left,
    bottom: sheet ? box.bottom - inspector.top : 0,
    left: 0,
  };
}
