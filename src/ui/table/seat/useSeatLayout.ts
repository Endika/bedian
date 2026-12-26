import { useCallback, useState } from 'preact/hooks';
import type { Split } from '../../../application/table/split';
import { shownTab, type TableTab, visibleTabs } from '../../../application/table/tabs';
import { useReading } from '../useReading';

type Panels = { copilot: boolean; sheet: boolean; fighting: boolean };

/** What of the table is on screen: the board, the panel of the chosen tab, or both. */
export function useSeatLayout(wide: boolean, panels: Panels) {
  const [selectedTab, setSelectedTab] = useState<TableTab>('chat');
  const tabs = visibleTabs(panels.copilot, panels.sheet);
  const alone = tabs.length < 2;
  const tab = shownTab(selectedTab, tabs);
  const [asked, setSplit] = useState<Split>('half');
  const split = wide ? 'half' : asked;
  const boardVisible = split !== 'panel';
  const panelVisible = split !== 'board';
  const chatVisible = panelVisible && tab === 'chat';
  const [reading, setReading] = useReading(wide);
  // The map is needed whole in a fight; out of one it gives way to whoever reads on a small screen.
  const [absorbed, setAbsorbed] = useState(false);
  const mapGivesWay = absorbed && !wide && split === 'half' && chatVisible && !panels.fighting;
  const openTab = (chosen: TableTab) => {
    setSelectedTab(chosen);
    setSplit((now) => (now === 'board' ? 'half' : now));
  };
  // A target is chosen on the board, so it has to be in sight.
  const showBoard = useCallback(() => setSplit((now) => (now === 'panel' ? 'half' : now)), []);

  return {
    tabs,
    tab,
    alone,
    openTab,
    split,
    setSplit,
    boardVisible,
    panelVisible,
    chatVisible,
    reading,
    setReading,
    mapGivesWay,
    setAbsorbed,
    showBoard,
  };
}
