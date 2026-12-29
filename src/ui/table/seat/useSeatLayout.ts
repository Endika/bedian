import { useCallback, useState } from 'preact/hooks';
import type { Split } from '../../../application/table/split';
import { shownTab, type TableTab, visibleTabs } from '../../../application/table/tabs';
import { useReading } from '../useReading';

type Panels = { copilot: boolean; sheet: boolean; fighting: boolean };

export function useSeatLayout(wide: boolean, panels: Panels) {
  const [selectedTab, setSelectedTab] = useState<TableTab>('chat');
  const tabs = visibleTabs(panels.copilot, panels.sheet);
  const alone = tabs.length < 2;
  const tab = shownTab(selectedTab, tabs);
  const [asked, setSplit] = useState<Split>('half');
  const split = wide ? 'half' : asked;
  const panelVisible = split !== 'board';
  // On a small screen the sheet needs all the room there is.
  const sheetAlone = !wide && panelVisible && tab === 'sheet';
  const boardVisible = split !== 'panel' && !sheetAlone;
  const chatVisible = panelVisible && tab === 'chat';
  const [reading, setReading] = useReading(wide);
  // The map is needed whole in a fight; out of one it gives way to the reader on a small screen.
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
    sheetAlone,
    reading,
    setReading,
    mapGivesWay,
    setAbsorbed,
    showBoard,
  };
}
