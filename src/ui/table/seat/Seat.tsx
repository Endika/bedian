import { useCallback, useState } from 'preact/hooks';
import type { BoardSummary } from '../../../application/board/BoardGateway';
import {
  GM_VIEWER,
  openingViewer,
  PARTY_VIEWER,
} from '../../../application/board/table/viewpoints';
import { currentEntry } from '../../../application/combat/combatTexts';
import { fightOn } from '../../../application/effects/combatDice';
import { storyBegun } from '../../../application/gamelog/storyBegun';
import { mayAskForRest } from '../../../application/rest/askForRest';
import { sessionClosed } from '../../../application/table/sessionClosed';
import { turnBanner } from '../../../application/table/turnBanner';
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
import { MapWanted } from '../MapWanted';
import { QuickStart } from '../QuickStart';
import { SheetPanel } from '../SheetPanel';
import { StartAdventure } from '../StartAdventure';
import { TableHeader } from '../TableHeader';
import { TableTabs } from '../TableTabs';
import { TurnBanner } from '../TurnBanner';
import { useAiThinking } from '../useAiThinking';
import { useChatUnread } from '../useChatUnread';
import { useTurn } from '../useTurn';
import { useWide } from '../useWide';
import { withEffects } from '../withEffects';
import '../../board/tableBoard.css';
import '../../dice/dice.css';
import '../layout.css';
import { BoardArea } from './BoardArea';
import { Gone } from './Gone';
import { Panel } from './Panel';
import { QuickHint } from './QuickHint';
import { Rolling } from './Rolling';
import { SplitHandle } from './SplitHandle';
import { ThrownDie } from './ThrownDie';
import { useNames } from './useNames';
import { useNewcomers } from './useNewcomers';
import { useSeatDice } from './useSeatDice';
import { useSeatLayout } from './useSeatLayout';
import { useSheetShown } from './useSheetShown';
import { useTableSettings } from './useTableSettings';

const SEAT_REFRESH_MS = 5000;

type SeatProps = {
  campaignId: string;
  settingsPath: string;
  userId: string;
  /** No dossier, no scenes, and a map to pick when there is none. */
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
  const [boardTokens, setBoardTokens] = useState<readonly BoardToken[]>([]);
  const [cellFeet, setCellFeet] = useState<number | null>(null);
  const sheet = useSheetShown(boardTokens, { userId, isGm }, seats);
  const closed = gmMode === 'ia' && sessionClosed(record.events);
  const turnNote = turnBanner(
    turn.state,
    { isGm },
    seats,
    turn.aiAvailable,
    combat.view,
    closed,
  ).text;
  const withCopilot = isGm && gmMode === 'copiloto';
  const layout = useSeatLayout(wide, {
    copilot: withCopilot,
    sheet: sheet.target !== null,
    fighting: combat.view !== null,
  });
  const { tabs, tab, alone, openTab, split, reading } = layout;
  const { boardVisible, panelVisible, chatVisible, mapGivesWay, sheetAlone } = layout;
  const [boardShown, setBoardShown] = useState(false);
  const [boards, setBoards] = useState<readonly BoardSummary[]>([]);
  const [boardChoice, setBoardChoice] = useState<BoardChoice | null>(null);
  const [arrival, setArrival] = useState<{ boardId: string; seq: number } | null>(null);
  // Dice are thrown only where the board shows them; elsewhere the result goes straight to the chat.
  const animates = boardShown && boardVisible;
  const asGm = viewerOfTable === GM_VIEWER;
  const { hold, rolls, told } = useSeatDice({ campaignId, userId, isGm, asGm, animates, record });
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

  const aimAt = useCallback(
    (next: Aim | null) => {
      setAim(next);
      if (next !== null) layout.showBoard();
    },
    [layout.showBoard],
  );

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
        data-sheet-alone={sheetAlone}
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
          closed={closed}
          quiet={chatVisible}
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
              onClick={() => layout.setReading(!reading)}
            >
              {reading ? 'Volver al mapa' : 'Leer'}
            </button>
          ) : null}
        </div>
        <BoardArea
          shown={boardVisible}
          inert={reading}
          onEnlarge={mapGivesWay ? () => layout.setAbsorbed(false) : null}
        >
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
        </BoardArea>
        {wide || sheetAlone ? null : (
          <SplitHandle split={split} unread={unread} onSplit={layout.setSplit} />
        )}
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
            turnNote={!wide && combat.view !== null ? null : turnNote}
            onReading={() => layout.setAbsorbed(true)}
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
