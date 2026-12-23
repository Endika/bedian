import type { ComponentChildren } from 'preact';
import { TAB_LABELS, type TableTab } from '../../../application/table/tabs';
import { panelId, tabId } from '../TableTabs';

/** What a tab of the table shows; with no tabs to choose from, a region with its name. */
export const Panel = ({
  of,
  shown,
  alone,
  children,
}: {
  of: TableTab;
  shown: boolean;
  /** Whether it stands without tabs. */
  alone: boolean;
  children: ComponentChildren;
}) => (
  <div
    class={`table-panel table-${of}`}
    id={panelId(of)}
    data-shown={shown}
    {...(alone
      ? { role: 'region', 'aria-label': TAB_LABELS[of] }
      : { role: 'tabpanel', 'aria-labelledby': tabId(of) })}
  >
    {children}
  </div>
);
