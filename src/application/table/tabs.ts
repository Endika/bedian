export type TableTab = 'board' | 'combat' | 'chat' | 'sheet' | 'copilot';

export const TAB_LABELS: Readonly<Record<TableTab, string>> = {
  board: 'Tablero',
  combat: 'Combate',
  chat: 'Chat',
  sheet: 'Ficha',
  copilot: 'Copiloto',
};

/**
 * The tabs to offer, in order; with room the board is the left column and has no tab, and the combat sits over
 * the chat. The sheet has a tab when there is a sheet to read, and the combat while there is one.
 */
export function visibleTabs(
  withCopilot: boolean,
  wide: boolean,
  withSheet: boolean,
  withCombat: boolean,
): readonly TableTab[] {
  return [
    ...(wide ? [] : (['board'] as const)),
    ...(wide || !withCombat ? [] : (['combat'] as const)),
    'chat',
    ...(withSheet ? (['sheet'] as const) : []),
    ...(withCopilot ? (['copilot'] as const) : []),
  ];
}

/** The tab to show: the one chosen if it is on offer (the screen or the table may have changed), else the chat. */
export function shownTab(selected: TableTab, tabs: readonly TableTab[]): TableTab {
  return tabs.includes(selected) ? selected : 'chat';
}

const MOVES = new Map<string, (at: number, last: number) => number>([
  ['ArrowRight', (at, last) => (at === last ? 0 : at + 1)],
  ['ArrowLeft', (at, last) => (at <= 0 ? last : at - 1)],
  ['Home', () => 0],
  ['End', (_at, last) => last],
]);

/** Where an arrow key takes the focus among the tabs, or null for any other key. */
export function moveTab(tabs: readonly TableTab[], from: TableTab, key: string): TableTab | null {
  const move = MOVES.get(key);
  if (move === undefined) return null;
  return tabs[move(tabs.indexOf(from), tabs.length - 1)] ?? null;
}

/** How many events came after the last one the person has seen. */
export function unreadAfter(events: readonly { seq: number }[], seen: number): number {
  return events.filter((event) => event.seq > seen).length;
}
