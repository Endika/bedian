export function scrollToShow(
  top: number,
  height: number,
  rowTop: number,
  rowHeight: number,
): number {
  if (rowTop < top) return rowTop;
  return rowTop + rowHeight > top + height ? rowTop + rowHeight - height : top;
}
