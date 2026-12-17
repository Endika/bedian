import { useRef } from 'preact/hooks';
import { moveTab, TAB_LABELS, type TableTab } from '../../application/table/tabs';

type Props = {
  tabs: readonly TableTab[];
  selected: TableTab;
  onSelect: (tab: TableTab) => void;
  /** Lines of the chat not yet read, shown on its tab. */
  unread: number;
};

export const tabId = (tab: TableTab) => `table-tab-${tab}`;
export const panelId = (tab: TableTab) => `table-panel-${tab}`;

/** The tabs of the table: the panels they open stay mounted, so each keeps its own state. */
export function TableTabs({ tabs, selected, onSelect, unread }: Props) {
  const list = useRef<HTMLDivElement>(null);
  const go = (event: KeyboardEvent, from: TableTab) => {
    const to = moveTab(tabs, from, event.key);
    if (to === null) return;
    event.preventDefault();
    onSelect(to);
    list.current?.querySelector<HTMLElement>(`#${tabId(to)}`)?.focus();
  };
  return (
    <div class="table-tabs" role="tablist" aria-label="Partes de la mesa" ref={list}>
      {tabs.map((tab) => (
        <button
          key={tab}
          type="button"
          role="tab"
          id={tabId(tab)}
          class="table-tab"
          aria-selected={tab === selected}
          aria-controls={panelId(tab)}
          tabIndex={tab === selected ? 0 : -1}
          onClick={() => onSelect(tab)}
          onKeyDown={(event) => go(event, tab)}
        >
          {TAB_LABELS[tab]}
          {tab === 'chat' && unread > 0 ? (
            <span class="table-tab-badge">
              <span aria-hidden="true">{unread}</span>
              <span class="visually-hidden">{`, ${unread} sin leer`}</span>
            </span>
          ) : null}
        </button>
      ))}
    </div>
  );
}
