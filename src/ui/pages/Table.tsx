import type { ComponentChildren } from 'preact';
import { useCallback, useEffect, useMemo, useState } from 'preact/hooks';
import { useRoute } from 'preact-iso';
import { UNCONFIGURED_MESSAGE } from '../../application/auth/messages';
import type { BoardSummary } from '../../application/board/BoardGateway';
import { sheetTargetOf } from '../../application/board/table/sheetTarget';
import { GM_VIEWER, openingViewer, PARTY_VIEWER } from '../../application/board/table/viewpoints';
import type { CampaignRole } from '../../application/campaign/CampaignAccess';
import { campaignErrorMessage } from '../../application/campaign/messages';
import { principalOf } from '../../application/campaign/seats';
import type { CombatView } from '../../application/combat/CombatGateway';
import type { RollMessage } from '../../application/dice/RollMessage';
import { rollerPiece } from '../../application/dice/rollerToken';
import { fightOn } from '../../application/effects/combatDice';
import { actorName } from '../../application/gamelog/actorName';
import type { GameActor } from '../../application/gamelog/GameEvent';
import { withBase } from '../../application/navigation/paths';
import { mayAskForRest } from '../../application/rest/askForRest';
import { ownCharacterToken } from '../../application/table/ownSheet';
import { createSpeakers } from '../../application/table/speakers';
import { shownTab, TAB_LABELS, type TableTab, visibleTabs } from '../../application/table/tabs';
import type { BoardToken } from '../../domain/board/BoardToken';
import { type BarColors, DEFAULT_BAR_COLORS } from '../../domain/campaign/barColors';
import { DEFAULT_DISTANCE_UNIT, type DistanceUnit } from '../../domain/campaign/distanceUnit';
import type { GmMode } from '../../domain/campaign/tableSettings';
import { useProfile } from '../auth/ProfileProvider';
import { useSessionState } from '../auth/SessionProvider';
import { TableBoard } from '../board/TableBoard';
import type { Portraits } from '../board/usePortraits';
import { useSeatList } from '../board/useSeats';
import type { Aim } from '../board/useTableControl';
import { useSandbox } from '../campaign/useSandbox';
import { ChatPanel } from '../chat/ChatPanel';
import { useGameLog } from '../chat/useGameLog';
import { CombatControls } from '../combat/CombatControls';
import { CombatPanel } from '../combat/CombatPanel';
import { TurnBar } from '../combat/TurnBar';
import { useCombat } from '../combat/useCombat';
import { CopilotPanel } from '../copilot/CopilotPanel';
import { DiceSettings } from '../dice/DiceSettings';
import { DiceTray } from '../dice/DiceTray';
import { DieStage } from '../dice/DieStage';
import { RollLog } from '../dice/RollLog';
import { useTableRolls } from '../dice/useTableRolls';
import { PageHeader } from '../layout/PageHeader';
import { useServices } from '../services/ServicesProvider';
import { QuickStart } from '../table/QuickStart';
import { SheetPanel } from '../table/SheetPanel';
import { StartAdventure } from '../table/StartAdventure';
import { TableHeader } from '../table/TableHeader';
import { panelId, TableTabs, tabId } from '../table/TableTabs';
import { TurnBanner } from '../table/TurnBanner';
import { useChatUnread } from '../table/useChatUnread';
import { useSceneHold } from '../table/useSceneHold';
import { useTurn } from '../table/useTurn';
import { useWide } from '../table/useWide';
import { withEffects } from '../table/withEffects';
import '../board/tableBoard.css';
import '../dice/dice.css';
import '../table/layout.css';

const TITLE = 'Mesa';
const YOU = 'Tú';
const SOMEONE = 'Alguien de la mesa';
const SEAT_REFRESH_MS = 5000;

type SeatProps = {
  campaignId: string;
  settingsPath: string;
  userId: string;
  /** The quick game: no dossier, no scenes, and a map to pick when there is none. */
  quick?: boolean;
};

function Seat({ campaignId, settingsPath, userId, quick = false }: SeatProps) {
  const { campaigns } = useServices();
  const { displayName, dieColor } = useProfile();
  const [role, setRole] = useState<CampaignRole | null>(null);
  const [gmMode, setGmMode] = useState<GmMode | null>(null);
  const [distanceUnit, setDistanceUnit] = useState<DistanceUnit>(DEFAULT_DISTANCE_UNIT);
  const [barColors, setBarColors] = useState<BarColors>(DEFAULT_BAR_COLORS);
  const record = useGameLog(campaignId);
  const turn = useTurn(campaignId, userId);
  const isGm = role === 'gm';
  const [removed, setRemoved] = useState(false);
  const seatList = useSeatList(campaignId, true, SEAT_REFRESH_MS, () => setRemoved(true));
  const { seats } = seatList;
  const opening = openingViewer(role, gmMode, seatList);
  const [lookingFrom, setLookingFrom] = useState<string | null>(null);
  const viewerOfTable = role === null ? null : isGm ? (lookingFrom ?? opening) : PARTY_VIEWER;
  const combat = useCombat(campaignId, viewerOfTable, turn.pushOn);
  const wide = useWide();
  const [selectedTab, setSelectedTab] = useState<TableTab>('board');
  const [boardTokens, setBoardTokens] = useState<readonly BoardToken[]>([]);
  const [cellFeet, setCellFeet] = useState<number | null>(null);
  const [viewedId, setViewedId] = useState<string | null>(null);
  const viewer = { userId, isGm };
  const own = ownCharacterToken(boardTokens, userId);
  const viewed = boardTokens.find((token) => token.id === viewedId) ?? null;
  const sheetOf = viewed ?? own;
  const sheet = sheetOf ? sheetTargetOf(sheetOf, viewer) : null;
  const withCopilot = isGm && gmMode === 'copiloto';
  const tabs = visibleTabs(withCopilot, wide, sheet !== null, combat.view !== null);
  const bareChat = tabs.length < 2;
  const tab = shownTab(selectedTab, tabs);
  const boardVisible = wide || tab === 'board';
  const [boardShown, setBoardShown] = useState(false);
  const [boards, setBoards] = useState<readonly BoardSummary[]>([]);
  const [hinted, setHinted] = useState(false);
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
  const unread = useChatUnread(told.events, told.loaded, tab === 'chat');
  const [allowPhysical, setAllowPhysical] = useState(false);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);

  useEffect(() => {
    let cancelled = false;
    campaigns.getSettings(campaignId).then((result) => {
      if (cancelled) return;
      if (result.ok) {
        setAllowPhysical(result.value.allowPhysicalDice);
        setRole(result.value.role);
        setGmMode(result.value.gmMode);
        setDistanceUnit(result.value.distanceUnit);
        setBarColors(result.value.barColors);
      } else setSettingsError(campaignErrorMessage(result.error));
    });
    return () => {
      cancelled = true;
    };
  }, [campaigns, campaignId]);

  const togglePhysical = async (id: string, allowed: boolean) => {
    if (savingSettings) return;
    setSettingsError(null);
    setSavingSettings(true);
    const result = await campaigns.setPhysicalDice(id, allowed);
    setSavingSettings(false);
    if (result.ok) setAllowPhysical(result.value.allowPhysicalDice);
    else setSettingsError(campaignErrorMessage(result.error));
  };

  const whoOf = (roll: RollMessage) =>
    roll.actorId === userId
      ? (displayName ?? YOU)
      : (seats.find((seat) => seat.userId === roll.actorId)?.displayName ?? SOMEONE);

  const [selectedToken, setSelectedToken] = useState<string | null>(null);
  const [aim, setAim] = useState<Aim | null>(null);
  const speakers = useMemo(
    () => createSpeakers({ seats, tokens: boardTokens, viewerId: userId }),
    [seats, boardTokens, userId],
  );
  const whoOfActor = useCallback(
    (actor: GameActor) =>
      actorName(actor, {
        userId,
        ownName: displayName,
        nameOf: (id) => seats.find((seat) => seat.userId === id)?.displayName,
        companionName: (id) => {
          const seat = seats.find((candidate) => candidate.id === id);
          return seat && principalOf(seat)?.name;
        },
      }),
    [userId, displayName, seats],
  );

  const colorOf = (roll: RollMessage | undefined) => {
    if (!roll || roll.source === 'ai') return null;
    return roll.actorId === userId ? dieColor : (rolls.colors[roll.actorId] ?? null);
  };

  const { thrown } = rolls;
  const die = (tokens: readonly BoardToken[], portraits?: Portraits) => (
    <DieStage
      overlay
      roll={thrown?.shown ?? null}
      waiting={rolls.phase === 'waiting'}
      waitingSides={rolls.shakeSides}
      waitingColor={dieColor}
      color={colorOf(thrown?.logged)}
      piece={rollerPiece(
        { actorId: thrown?.shown.actorId ?? userId, actorTokenId: thrown?.shown.actorTokenId },
        tokens,
        seats,
      )}
      portraits={portraits}
      onSettled={rolls.landed}
      bringIntoView={rolls.phase !== 'idle'}
    />
  );

  const panel = (
    which: TableTab,
    shown: boolean,
    className: string,
    children: ComponentChildren,
  ) => (
    <div
      class={className}
      id={panelId(which)}
      data-shown={shown}
      {...(bareChat
        ? { role: 'region', 'aria-label': TAB_LABELS[which] }
        : { role: 'tabpanel', 'aria-labelledby': tabId(which) })}
    >
      {children}
    </div>
  );

  const combatPanel = (shown: CombatView) => (
    <CombatPanel combat={shown} tokens={boardTokens} whole={asGm} speakers={speakers} />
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
      {isGm ? <CombatControls combat={combat} tokens={boardTokens} whole={asGm} /> : null}
    </TableHeader>
  );

  if (removed) {
    return (
      <>
        {header}
        <div class="panel" role="alert">
          <p>
            Ya no te sientas a esta mesa: la partida se ha borrado, has salido de ella o te han
            quitado la plaza. Para volver, necesitarás una invitación nueva.
          </p>
          <p>
            <a href={withBase('/campanas')}>Volver a tus campañas</a>
          </p>
        </div>
      </>
    );
  }

  return (
    <>
      {header}
      {isGm && !quick && gmMode === 'ia' ? (
        <StartAdventure campaignId={campaignId} log={record} onArrived={arrive} />
      ) : null}
      {quick && arrival && !hinted ? (
        <p class="panel table-quick-hint" role="status">
          Mapa en la mesa. Ahora pon a tus personajes: abre «Fichas» en el tablero y arrástralos a
          su casilla.{' '}
          <button type="button" class="button button-quiet" onClick={() => setHinted(true)}>
            Entendido
          </button>
        </p>
      ) : null}
      <div class="table-stage">
        <TurnBanner turn={turn} isGm={isGm} seats={seats} combat={combat}>
          <TurnBar
            campaignId={campaignId}
            combat={combat}
            tokens={boardTokens}
            selectedId={selectedToken}
            userId={userId}
            isGm={isGm}
            unit={distanceUnit}
            cellFeet={cellFeet}
            onAim={setAim}
          />
        </TurnBanner>
        {bareChat ? null : (
          <TableTabs tabs={tabs} selected={tab} onSelect={setSelectedTab} unread={unread} />
        )}
        <section
          class="table-panel table-board-area"
          role={wide ? undefined : 'tabpanel'}
          id={panelId('board')}
          aria-label={wide ? 'Tablero' : undefined}
          aria-labelledby={wide ? undefined : tabId('board')}
          data-shown={boardVisible}
        >
          <TableBoard
            tableSeats={seats}
            onTokens={setBoardTokens}
            onCellFeet={setCellFeet}
            onSelected={setSelectedToken}
            onLookingFrom={setLookingFrom}
            opening={opening}
            onSheet={(token) => {
              setViewedId(token.id);
              setSelectedTab('sheet');
            }}
            campaignId={campaignId}
            role={role}
            userId={userId}
            unit={distanceUnit}
            barColors={barColors}
            blows={animates && fightOn(record.events) ? { landed: hold.landed } : undefined}
            overlay={
              boardVisible
                ? withEffects((tokens, _, portraits) => die(tokens, portraits), {
                    fresh: record.fresh,
                    asGm,
                    held: rolls.held,
                    told: hold.tell,
                  })
                : undefined
            }
            onShown={setBoardShown}
            onBoards={setBoards}
            arrival={arrival}
            combat={combat.view}
            turnActs={combat}
            aim={aim}
            start={quick ? <QuickStart campaignId={campaignId} onStarted={arrive} /> : undefined}
          />
        </section>
        {combat.view !== null && !wide
          ? panel('combat', tab === 'combat', 'table-panel table-combat', combatPanel(combat.view))
          : null}
        {panel(
          'chat',
          tab === 'chat',
          'table-panel table-chat',
          <>
            {combat.view !== null && wide ? combatPanel(combat.view) : null}
            <ChatPanel
              campaignId={campaignId}
              log={told}
              userId={userId}
              whoOf={whoOfActor}
              speakers={speakers}
              asGm={asGm}
              tokens={boardTokens}
              isGm={isGm}
              selectedId={selectedToken}
              queued={turn.state.phase !== 'players'}
              active={tab === 'chat'}
              rolling={
                <>
                  <DiceTray
                    campaignId={campaignId}
                    isGm={isGm}
                    allowPhysical={allowPhysical}
                    {...rolls.tray}
                  >
                    <DiceSettings
                      role={role}
                      settingsPath={settingsPath}
                      allowPhysical={allowPhysical}
                      saving={savingSettings}
                      error={settingsError}
                      onToggle={(allowed) => togglePhysical(campaignId, allowed)}
                    />
                  </DiceTray>
                  <details class="chat-roll-detail">
                    <summary>Detalle de las tiradas</summary>
                    {rolls.revealError ? (
                      <p class="form-error" role="alert">
                        {rolls.revealError}
                      </p>
                    ) : null}
                    <RollLog
                      rolls={rolls.log}
                      whoOf={whoOf}
                      secrets={rolls.secrets}
                      isGm={isGm}
                      onReveal={rolls.reveal}
                    />
                  </details>
                </>
              }
            />
          </>,
        )}
        {sheet
          ? panel(
              'sheet',
              tab === 'sheet',
              'table-panel table-sheet',
              <SheetPanel
                target={sheet}
                campaignId={campaignId}
                rests={!quick}
                asksRests={mayAskForRest({ quick, gmMode })}
                back={
                  viewed === null
                    ? null
                    : own !== null && own.id !== viewed.id
                      ? { label: 'Ver mi ficha', run: () => setViewedId(null) }
                      : own === null
                        ? { label: 'Cerrar la ficha', run: () => setViewedId(null) }
                        : null
                }
              />,
            )
          : null}
        {withCopilot
          ? panel(
              'copilot',
              tab === 'copilot',
              'table-panel table-copilot',
              <CopilotPanel campaignId={campaignId} onApproved={turn.pushOn} />,
            )
          : null}
      </div>
    </>
  );
}

/** The test table of the person, which has to be opened before there is a campaign to sit at. */
function SandboxSeat({ userId }: { userId: string }) {
  const { campaignId, error } = useSandbox();
  if (error) {
    return (
      <>
        <TableHeader campaignId={null} campaignRole={null} gmMode={null} />
        <p class="panel" role="alert">
          {error}
        </p>
      </>
    );
  }
  if (!campaignId) {
    return (
      <>
        <TableHeader campaignId={null} campaignRole={null} gmMode={null} />
        <p class="panel" role="status">
          Preparando la mesa…
        </p>
      </>
    );
  }
  return <Seat campaignId={campaignId} settingsPath="/mesa/ajustes" userId={userId} quick />;
}

export function Table() {
  const { features } = useServices();
  const { id } = useRoute().params as { id?: string };
  const { session, ready } = useSessionState();

  if (!features.accounts) {
    return (
      <>
        <PageHeader title={TITLE} />
        <p class="panel" role="status">
          {UNCONFIGURED_MESSAGE}
        </p>
      </>
    );
  }

  if (!ready) return <PageHeader title={TITLE} />;

  if (!session) {
    return (
      <>
        <PageHeader title={TITLE} />
        <p class="panel">
          La puerta está cerrada: <a href={withBase('/entrar')}>entra primero</a> para sentarte a la
          mesa.
        </p>
      </>
    );
  }

  return id ? (
    <Seat
      key={id}
      campaignId={id}
      settingsPath={`/campanas/${id}/ajustes`}
      userId={session.userId}
    />
  ) : (
    <SandboxSeat userId={session.userId} />
  );
}
