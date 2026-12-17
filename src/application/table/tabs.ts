export type TableTab = 'board' | 'chat' | 'dice' | 'copilot';

export const TAB_LABELS: Readonly<Record<TableTab, string>> = {
  board: 'Tablero',
  chat: 'Chat',
  dice: 'Dados',
  copilot: 'Copiloto',
};

/** The tabs to offer, in order; with room the board is the left column and has no tab. */
export function visibleTabs(withCopilot: boolean, wide: boolean): readonly TableTab[] {
  return [
    ...(wide ? [] : (['board'] as const)),
    'chat',
    'dice',
    ...(withCopilot ? (['copilot'] as const) : []),
  ];
}

/** The tab to show: the one chosen if it is on offer (the screen or the table may have changed), else the chat. */
export function shownTab(selected: TableTab, tabs: readonly TableTab[]): TableTab {
  return tabs.includes(selected) ? selected : 'chat';
}

const targetIndex = (key: string, at: number, last: number): number | null => {
  switch (key) {
    case 'ArrowRight':
      return at === last ? 0 : at + 1;
    case 'ArrowLeft':
      return at <= 0 ? last : at - 1;
    case 'Home':
      return 0;
    case 'End':
      return last;
    default:
      return null;
  }
};

/** Where an arrow key takes the focus among the tabs, or null for any other key. */
export function moveTab(tabs: readonly TableTab[], from: TableTab, key: string): TableTab | null {
  const index = targetIndex(key, tabs.indexOf(from), tabs.length - 1);
  return index === null ? null : (tabs[index] ?? null);
}

/** How many events came after the last one the person has seen. */
export function unreadAfter(events: readonly { seq: number }[], seen: number): number {
  return events.filter((event) => event.seq > seen).length;
}
