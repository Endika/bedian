export type TableTab = 'chat' | 'sheet' | 'copilot';

export const TAB_LABELS: Readonly<Record<TableTab, string>> = {
  chat: 'Chat',
  sheet: 'Ficha',
  copilot: 'Copiloto',
};

export function visibleTabs(withCopilot: boolean, withSheet: boolean): readonly TableTab[] {
  return [
    'chat',
    ...(withSheet ? (['sheet'] as const) : []),
    ...(withCopilot ? (['copilot'] as const) : []),
  ];
}

/** The chosen one if still offered, else the chat. */
export function shownTab(selected: TableTab, tabs: readonly TableTab[]): TableTab {
  return tabs.includes(selected) ? selected : 'chat';
}

const MOVES = new Map<string, (at: number, last: number) => number>([
  ['ArrowRight', (at, last) => (at === last ? 0 : at + 1)],
  ['ArrowLeft', (at, last) => (at <= 0 ? last : at - 1)],
  ['Home', () => 0],
  ['End', (_at, last) => last],
]);

export function moveTab(tabs: readonly TableTab[], from: TableTab, key: string): TableTab | null {
  const move = MOVES.get(key);
  if (move === undefined) return null;
  return tabs[move(tabs.indexOf(from), tabs.length - 1)] ?? null;
}

export function unreadAfter(events: readonly { seq: number }[], seen: number): number {
  return events.filter((event) => event.seq > seen).length;
}
