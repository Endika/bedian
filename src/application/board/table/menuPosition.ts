import type { Size } from '../editor/viewport';

export const MENU_WIDTH = 224;
const ITEM_HEIGHT = 44;
const PADDING = 8;
const MARGIN = 8;

export const menuHeight = (items: number): number => items * ITEM_HEIGHT + 2 * PADDING;

type Box = { x: number; y: number; width: number; height: number };

const clamp = (value: number, room: number): number => Math.max(MARGIN, Math.min(value, room));

/** Right of the token, top aligned; left, or bottom aligned, when it does not fit. */
export function menuPosition(box: Box, menu: Size, stage: Size): { left: number; top: number } {
  const right = box.x + box.width;
  const left = right + menu.width + MARGIN > stage.width ? box.x - menu.width : right;
  const below =
    box.y + menu.height + MARGIN > stage.height ? box.y + box.height - menu.height : box.y;
  return {
    left: clamp(left, stage.width - menu.width - MARGIN),
    top: clamp(below, stage.height - menu.height - MARGIN),
  };
}
