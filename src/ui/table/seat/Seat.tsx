import { useCallback, useMemo, useState } from 'preact/hooks';
import type { BoardSummary } from '../../../application/board/BoardGateway';
import {
  GM_VIEWER,
  openingViewer,
  PARTY_VIEWER,
} from '../../../application/board/table/viewpoints';
import { currentEntry } from '../../../application/combat/combatTexts';
import { fightOn } from '../../../application/effects/combatDice';
import { storyBegun } from '../../../application/gamelog/storyBegun';
import { withBase } from '../../../application/navigation/paths';
import { mayAskForRest } from '../../../application/rest/askForRest';
import { sessionClosed } from '../../../application/table/sessionClosed';
import type { Split } from '../../../application/table/split';
import { shownTab, type TableTab, visibleTabs } from '../../../application/table/tabs';
import type { BoardToken } from '../../../domain/board/BoardToken';
import { type BoardChoice, BoardMenu } from '../../board/BoardMenu';
import { TableBoard } from '../../board/TableBoard';
import { useSeatList } from '../../board/useSeats';
import type { Aim } from '../../board/useTableControl';
import { ChatPanel } from '../../chat/ChatPanel';
import { useGameLog } from '../../chat/useGameLog';
import { CombatControls } from '../../combat/CombatControls';
import { CombatPanel } from '../../combat/CombatPanel';
import { TurnBar } from '../../combat/TurnBar';
import { useCombat } from '../../combat/useCombat';
import { CopilotPanel } from '../../copilot/CopilotPanel';
import { useTableRolls } from '../../dice/useTableRolls';
import { MapWanted } from '../MapWanted';
import { QuickStart } from '../QuickStart';
import { SheetPanel } from '../SheetPanel';
import { StartAdventure } from '../StartAdventure';
import { TableHeader } from '../TableHeader';
import { TableTabs } from '../TableTabs';
import { TurnBanner } from '../TurnBanner';
import { useAiThinking } from '../useAiThinking';
import { useChatUnread } from '../useChatUnread';
import { useReading } from '../useReading';
import { useSceneHold } from '../useSceneHold';
import { useTurn } from '../useTurn';
import { useWide } from '../useWide';
import { withEffects } from '../withEffects';
import '../../board/tableBoard.css';
import '../../dice/dice.css';
import '../layout.css';
import { Panel } from './Panel';
import { QuickHint } from './QuickHint';
import { Rolling } from './Rolling';
import { SplitHandle } from './SplitHandle';
import { ThrownDie } from './ThrownDie';
import { useNames } from './useNames';
import { useNewcomers } from './useNewcomers';
import { useSheetShown } from './useSheetShown';
import { useTableSettings } from './useTableSettings';

const SEAT_REFRESH_MS = 5000;

const Gone = () => (
  <div class="panel" role="alert">
    <p>
      Ya no te sientas a esta mesa: la partida se ha borrado, has salido de ella o te han quitado la
      plaza. Para volver, necesitarás una invitación nueva.
    </p>
    <p>
      <a href={withBase('/campanas')}>Volver a tus campañas</a>
    </p>
  </div>
);

type SeatProps = {
  campaignId: string;
  settingsPath: string;
  userId: string;
  /** The quick game: no dossier, no scenes, and a map to pick when there is none. */
  quick?: boolean;
};

export function Seat({ campaignId, settingsPath, userId, quick = false }: SeatProps) {
  const settings = useTableSettings(campaignId);
  const { role, gmMode, distanceUnit, barColors } = settings;
  const record = useGameLog(campaignId);
  const turn = useTurn(campaignId, userId);
  const isGm = role === 'gm';
  const thinking = useAiThinking(turn.state, gmMode === 'ia' && turn.aiAvailable && !turn.asking);
  const [removed, setRemoved] = useState(false);
  const seatList = useSeatList(campaignId, true, SEAT_REFRESH_MS, () => setRemoved(true));
  const { seats } = seatList;
  const opening = openingViewer(role, gmMode, seatList);
  const [lookingFrom, setLookingFrom] = useState<string | null>(null);
  const viewerOfTable = role === null ? null : isGm ? (lookingFrom ?? opening) : PARTY_VIEWER;
  const combat = useCombat(campaignId, viewerOfTable, turn.pushOn);
  const wide = useWide();
  const [selectedTab, setSelectedTab] = useState<TableTab>('chat');
  const [boardTokens, setBoardTokens] = useState<readonly BoardToken[]>([]);
  const [cellFeet, setCellFeet] = useState<number | null>(null);
  const sheet = useSheetShown(boardTokens, { userId, isGm }, seats);
  const withCopilot = isGm && gmMode === 'copiloto';
  const tabs = visibleTabs(withCopilot, sheet.target !== null);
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
  const mapGivesWay = absorbed && !wide && split === 'half' && chatVisible && combat.view === null;
  const [boardShown, setBoardShown] = useState(false);
  const [boards, setBoards] = useState<readonly BoardSummary[]>([]);
  const [boardChoice, setBoardChoice] = useState<BoardChoice | null>(null);
  const [arrival, setArrival] = useState<{ boardId: string; seq: number } | null>(null);
  // Dice are thrown only where the board shows them; elsewhere the result goes straight to the chat.
  const animates = boardShown && boardVisible;
  const asGm = viewerOfTable === GM_VIEWER;
  const hold = useSceneHold({ fresh: record.fresh, asGm, active: animates });
  const rolls = useTableRolls({
    campaignId,
    userId,
    isGm,
    animates,
    events: record.events,
    fresh: record.fresh,
    asGm,
    fighting: fightOn(record.events),
    waiting: hold.waiting,
    onSettled: record.refresh,
  });
  // The chat tells a fight when its blow lands, not before.
  const told = useMemo(
    () =>
      hold.withheld.size === 0
        ? record
        : { ...record, events: record.events.filter(({ seq }) => !hold.withheld.has(seq)) },
    [record, hold.withheld],
  );
  const unread = useChatUnread(told.events, told.loaded, chatVisible);
  const [selectedToken, setSelectedToken] = useState<string | null>(null);
  const [aim, setAim] = useState<Aim | null>(null);
  const [sheetSaved, setSheetSaved] = useState<string | null>(null);
  useNewcomers({
    active: gmMode === 'ia' && combat.view === null,
    boardId: boards.find(({ active }) => active)?.id,
    seats,
    tokens: boardTokens,
    isGm,
    begun: boardShown && storyBegun(record.events),
  });
  const turnTokens = (combat.view && currentEntry(combat.view)?.tokenIds) ?? [];
  const companions = seats
    .filter(({ controller }) => controller === 'ai')
    .flatMap(({ characters }) => characters.map(({ id }) => id));
  const names = useNames(userId, seats, boardTokens, settings.gmId);

  const openTab = (chosen: TableTab) => {
    setSelectedTab(chosen);
    setSplit((now) => (now === 'board' ? 'half' : now));
  };
  // A target is chosen on the board, so it has to be in sight.
  const aimAt = useCallback((next: Aim | null) => {
    setAim(next);
    if (next !== null) setSplit((now) => (now === 'panel' ? 'half' : now));
  }, []);

  const arrive = (boardId: string) =>
    setArrival((last) => ({ boardId, seq: (last?.seq ?? 0) + 1 }));

  const header = (
    <TableHeader
      campaignId={quick ? null : campaignId}
      campaignRole={role}
      gmMode={gmMode}
      boards={boards}
      onArrived={arrive}
    >
      {boardChoice ? <BoardMenu choice={boardChoice} combatOn={combat.view !== null} /> : null}
      {isGm && (boardChoice || combat.view) ? (
        <CombatControls combat={combat} tokens={boardTokens} whole={asGm} />
      ) : null}
    </TableHeader>
  );

  if (removed) {
    return (
      <>
        {header}
        <Gone />
      </>
    );
  }

  return (
    <>
      {header}
      {isGm && !quick && gmMode === 'ia' ? (
        <StartAdventure
          campaignId={campaignId}
          log={record}
          nobody={seatList.answered && seats.every(({ characters }) => characters.length === 0)}
          onArrived={arrive}
        />
      ) : null}
      {isGm && !quick ? (
        <MapWanted
          campaignId={campaignId}
          gmMode={gmMode}
          events={record.events}
          onArrived={arrive}
        />
      ) : null}
      {quick && arrival ? <QuickHint /> : null}
      <div
        class="table-stage"
        data-reading={reading}
        data-split={split}
        data-map-small={mapGivesWay}
      >
        {combat.view === null ? null : (
          <CombatPanel
            combat={combat.view}
            tokens={boardTokens}
            whole={asGm}
            speakers={names.speakers}
          />
        )}
        <TurnBanner
          turn={turn}
          isGm={isGm}
          seats={seats}
          combat={combat}
          closed={gmMode === 'ia' && sessionClosed(record.events)}
        >
          <TurnBar
            campaignId={campaignId}
            combat={combat}
            tokens={boardTokens}
            selectedId={selectedToken}
            userId={userId}
            isGm={isGm}
            unit={distanceUnit}
            cellFeet={cellFeet}
            sheetSaved={sheetSaved}
            onAim={aimAt}
          />
        </TurnBanner>
        <div class="table-choose">
          {alone ? null : (
            <TableTabs tabs={tabs} selected={tab} onSelect={openTab} unread={unread} />
          )}
          {wide ? (
            <button
              type="button"
              class="button button-quiet table-read"
              onClick={() => setReading(!reading)}
            >
              {reading ? 'Volver al mapa' : 'Leer'}
            </button>
          ) : null}
        </div>
        <section
          class="table-panel table-board-area"
          id="table-panel-board"
          aria-label="Tablero"
          data-shown={boardVisible}
          inert={reading}
        >
          {mapGivesWay ? (
            <button
              type="button"
              class="table-map-back"
              aria-label="Agrandar el mapa"
              onClick={() => setAbsorbed(false)}
            />
          ) : null}
          <TableBoard
            tableSeats={seats}
            onTokens={setBoardTokens}
            onCellFeet={setCellFeet}
            onSelected={setSelectedToken}
            onLookingFrom={setLookingFrom}
            opening={opening}
            onSheet={(token) => {
              sheet.view(token.id);
              openTab('sheet');
            }}
            campaignId={campaignId}
            role={role}
            userId={userId}
            unit={distanceUnit}
            gmId={settings.gmId}
            barColors={barColors}
            blows={animates && fightOn(record.events) ? { landed: hold.landed } : undefined}
            overlay={
              boardVisible
                ? withEffects(
                    (tokens, _, portraits) => (
                      <ThrownDie
                        rolls={rolls}
                        userId={userId}
                        seats={seats}
                        tokens={tokens}
                        portraits={portraits}
                      />
                    ),
                    {
                      fresh: record.fresh,
                      asGm,
                      held: rolls.held,
                      told: hold.tell,
                    },
                  )
                : undefined
            }
            onShown={setBoardShown}
            onBoards={setBoards}
            onChoice={setBoardChoice}
            arrival={arrival}
            combat={combat.view}
            turnActs={combat}
            aim={aim}
            start={quick ? <QuickStart campaignId={campaignId} onStarted={arrive} /> : undefined}
          />
        </section>
        {wide ? null : <SplitHandle split={split} unread={unread} onSplit={setSplit} />}
        <Panel of="chat" shown={chatVisible} alone={alone}>
          <ChatPanel
            campaignId={campaignId}
            log={told}
            userId={userId}
            whoOf={names.whoOfActor}
            speakers={names.speakers}
            asGm={asGm}
            tokens={boardTokens}
            isGm={isGm}
            aiRuns={gmMode === 'ia'}
            selectedId={selectedToken}
            turnOf={turnTokens}
            companions={companions}
            queued={gmMode !== 'humano' && turn.state.phase !== 'players'}
            thinking={thinking}
            onReading={() => setAbsorbed(true)}
            active={chatVisible}
            rolling={
              <Rolling
                campaignId={campaignId}
                settingsPath={settingsPath}
                settings={settings}
                rolls={rolls}
                whoOf={names.whoOfRoll}
              />
            }
          />
        </Panel>
        {sheet.target ? (
          <Panel of="sheet" shown={panelVisible && tab === 'sheet'} alone={alone}>
            <SheetPanel
              target={sheet.target}
              campaignId={campaignId}
              rests={!quick}
              asksRests={mayAskForRest({ quick, gmMode })}
              back={sheet.back}
              onSaved={setSheetSaved}
            />
          </Panel>
        ) : null}
        {withCopilot ? (
          <Panel of="copilot" shown={panelVisible && tab === 'copilot'} alone={alone}>
            <CopilotPanel campaignId={campaignId} onApproved={turn.pushOn} />
          </Panel>
        ) : null}
      </div>
    </>
  );
}
