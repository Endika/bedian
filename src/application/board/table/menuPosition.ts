import type { Size } from '../editor/viewport';

export const MENU_WIDTH = 224;
const ITEM_HEIGHT = 44;
const PADDING = 8;
const MARGIN = 8;

/** The height of a menu of `items` entries, as the stylesheet makes it. */
export const menuHeight = (items: number): number => items * ITEM_HEIGHT + 2 * PADDING;

type Box = { x: number; y: number; width: number; height: number };

const clamp = (value: number, room: number): number => Math.max(MARGIN, Math.min(value, room));

/**
 * Where a menu of `menu` size opens beside the token in `box`, over a stage of `stage` size: to the right
 * of the token and level with its top; to its left when it does not fit on the right, and bottom against
 * the token's when it does not fit below; always inside the stage as far as it is big enough.
 */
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
