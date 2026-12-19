/** Where a list scrolled to `top` must go for the row at `rowTop` (`rowHeight` tall) to be inside the `height` it shows. */
export function scrollToShow(
  top: number,
  height: number,
  rowTop: number,
  rowHeight: number,
): number {
  if (rowTop < top) return rowTop;
  return rowTop + rowHeight > top + height ? rowTop + rowHeight - height : top;
}
