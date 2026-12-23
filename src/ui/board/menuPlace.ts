import type { Size, View } from '../../application/board/editor/viewport';
import { edgeSegment } from '../../application/board/table/edgeSegment';
import { MENU_WIDTH, menuHeight, menuPosition } from '../../application/board/table/menuPosition';
import { asksCover } from '../../application/board/table/tokenMenu';
import type { EdgeAddress } from '../../domain/board/edges';
import type { OpenMenu } from './useTokenMenu';

type Rect = { x: number; y: number; width: number; height: number };

/** Beside a part of the map, given in cells, as it is seen on the screen. */
function beside({ x, y, width, height }: Rect, items: number, view: View, screen: Size) {
  const box = {
    x: x * view.cellPx + view.x,
    y: y * view.cellPx + view.y,
    width: width * view.cellPx,
    height: height * view.cellPx,
  };
  return menuPosition(box, { width: MENU_WIDTH, height: menuHeight(items) }, screen);
}

/** How tall the menu is taken to be, in entries: a form counts for the entries that take its room, and a tall one scrolls inside. */
function itemsOf(menu: OpenMenu): number {
  if (menu.acts || asksCover(menu.step)) return 12;
  if (menu.step === 'rename') return 3;
  if (menu.conditionsForm) return 19;
  if (menu.barForm) return menu.barForm.error ? 13 : 12;
  if (menu.borderForm) return 6;
  if (menu.amountForm) return menu.amountForm.error ? 5 : 4;
  return menu.entries.length + (menu.notice ? 2 : 0);
}

export function tokenMenuPlace(menu: OpenMenu, view: View, screen: Size) {
  const { x, y, size } = menu.token;
  return beside({ x, y, width: size, height: size }, itemsOf(menu), view, screen);
}

export function secretMenuPlace(edge: EdgeAddress, mapWidth: number, view: View, screen: Size) {
  const { x1, y1, x2, y2 } = edgeSegment(mapWidth, edge);
  return beside({ x: x1, y: y1, width: x2 - x1, height: y2 - y1 }, 2, view, screen);
}
