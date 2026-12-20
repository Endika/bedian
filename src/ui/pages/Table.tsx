import type { ComponentChildren } from 'preact';
import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { useRoute } from 'preact-iso';
import { UNCONFIGURED_MESSAGE } from '../../application/auth/messages';
import type { BoardSummary } from '../../application/board/BoardGateway';
import { sheetTargetOf } from '../../application/board/table/sheetTarget';
import { GM_VIEWER, openingViewer, PARTY_VIEWER } from '../../application/board/table/viewpoints';
import type { CampaignRole } from '../../application/campaign/CampaignAccess';
import { campaignErrorMessage } from '../../application/campaign/messages';
import { principalOf } from '../../application/campaign/seats';
import type { CombatView } from '../../application/combat/CombatGateway';
import { diceErrorMessage } from '../../application/dice/messages';
import { firstSides } from '../../application/dice/quickRolls';
import {
  isOpen,
  type OpenRoll,
  type RollMessage,
  type RollSecret,
} from '../../application/dice/RollMessage';
import { rollerPiece } from '../../application/dice/rollerToken';
import { mayReadSecret, mergeTableLog, unseenRolls } from '../../application/dice/tableLog';
import { actorName } from '../../application/gamelog/actorName';
import type { GameActor } from '../../application/gamelog/GameEvent';
import { withBase } from '../../application/navigation/paths';
import { askEvery, isNoticeOf } from '../../application/table/noticeRules';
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
import { useLiveRefresh } from '../board/useLiveRefresh';
import { useRefreshWhileVisible } from '../board/useRefreshWhileVisible';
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
import { PageHeader } from '../layout/PageHeader';
import { useServices } from '../services/ServicesProvider';
import { QuickStart } from '../table/QuickStart';
import { SceneBar } from '../table/SceneBar';
import { SheetPanel } from '../table/SheetPanel';
import { TableHeader } from '../table/TableHeader';
import { panelId, TableTabs, tabId } from '../table/TableTabs';
import { TurnBanner } from '../table/TurnBanner';
import { useChatUnread } from '../table/useChatUnread';
import { useTurn } from '../table/useTurn';
import { useWide } from '../table/useWide';
import { withEffects } from '../table/withEffects';
import '../board/tableBoard.css';
import '../dice/dice.css';
import '../table/layout.css';

const TITLE = 'Mesa';
const YOU = 'Tú';
const SOMEONE = 'Alguien de la mesa';
const LOG_REFRESH_MS = 5000;

type Phase = 'idle' | 'waiting' | 'animating';

/** A die to throw: what it shows, what goes to the log once it lands, and the secret that comes with it. */
type Landing = Pick<Throw, 'logged' | 'secret'>;

type Throw = { shown: OpenRoll; logged: RollMessage; secret?: RollSecret };

type SeatProps = {
  campaignId: string;
  settingsPath: string;
  userId: string;
  /** The quick game: no dossier, no scenes, and a map to pick when there is none. */
  quick?: boolean;
};

function Seat({ campaignId, settingsPath, userId, quick = false }: SeatProps) {
  const { campaigns, dice } = useServices();
  const { displayName, dieColor } = useProfile();
  const [role, setRole] = useState<CampaignRole | null>(null);
  const [gmMode, setGmMode] = useState<GmMode | null>(null);
  const [distanceUnit, setDistanceUnit] = useState<DistanceUnit>(DEFAULT_DISTANCE_UNIT);
  const [barColors, setBarColors] = useState<BarColors>(DEFAULT_BAR_COLORS);
  const record = useGameLog(campaignId);
  const turn = useTurn(campaignId, userId);
  const isGm = role === 'gm';
  const [removed, setRemoved] = useState(false);
  const seatList = useSeatList(campaignId, true, LOG_REFRESH_MS, () => setRemoved(true));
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
  const unread = useChatUnread(record.events, record.loaded, tab === 'chat');
  const [phase, setPhase] = useState<Phase>('idle');
  const phaseRef = useRef(phase);
  const missedLog = useRef(false);
  phaseRef.current = phase;
  const [shakeSides, setShakeSides] = useState(20);
  // What the stage plays, and keeps showing once it has landed until it fades or the next one comes.
  const [stage, setStage] = useState<Throw | null>(null);
  // A throw made for others is in the air: it is not in the log yet.
  const [flying, setFlying] = useState(false);
  const [queue, setQueue] = useState<readonly Throw[]>([]);
  const stageRef = useRef(stage);
  stageRef.current = stage;
  const flyingRef = useRef(flying);
  flyingRef.current = flying;
  const queueRef = useRef(queue);
  queueRef.current = queue;
  const [colors, setColors] = useState<Readonly<Record<string, string>>>({});
  const seen = useRef(new Set<string>());
  const hidden = useRef(false);
  const [log, setLog] = useState<readonly RollMessage[]>([]);
  const listedOnce = useRef(false);
  const [boardShown, setBoardShown] = useState(false);
  const [boards, setBoards] = useState<readonly BoardSummary[]>([]);
  const [hinted, setHinted] = useState(false);
  const [arrival, setArrival] = useState<{ boardId: string; seq: number } | null>(null);
  const [secrets, setSecrets] = useState<Readonly<Record<string, RollSecret>>>({});
  const secretsRef = useRef<Readonly<Record<string, RollSecret>>>({});
  const [revealError, setRevealError] = useState<string | null>(null);
  // Dice are thrown only where the board shows them; elsewhere the result goes straight to the chat.
  const animates = boardShown && boardVisible;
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

  const land = ({ logged, secret }: Landing) => {
    if (secret) {
      secretsRef.current = { ...secretsRef.current, [logged.id]: secret };
      setSecrets(secretsRef.current);
    }
    setLog((rolls) => mergeTableLog(rolls, [logged], userId));
  };

  const enqueue = (throws: readonly Throw[]) => {
    queueRef.current = [...queueRef.current, ...throws];
    setQueue(queueRef.current);
  };

  // What was thrown for others while someone rolls here is not lost: it goes to the log at once.
  const dropSpectating = () => {
    const thrown = flyingRef.current ? [stageRef.current as Throw] : [];
    for (const roll of [...thrown, ...queueRef.current]) land(roll);
    flyingRef.current = false;
    queueRef.current = [];
    setFlying(false);
    setQueue([]);
  };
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

  // Everyone's rolls, so a roll the gm reveals reaches the whole table; the secrets this person may read come with them.
  // While one of this person's own dice is in the air the list waits: it would write the result into the log before it lands.
  const refreshLog = async () => {
    if (phaseRef.current !== 'idle') {
      missedLog.current = true;
      return;
    }
    const [listed, palette] = await Promise.all([
      dice.listTable(campaignId),
      dice.tableDieColors(campaignId),
    ]);
    if (phaseRef.current !== 'idle') {
      missedLog.current = true;
      return;
    }
    if (!listed.ok) return;
    if (palette.ok) setColors(palette.value);
    // What others rolled since the last listing is thrown here too, from the same seed. The first
    // listing is the history of the table, and a tab that was hidden missed the throws: both only log.
    const quiet = !listedOnce.current || hidden.current;
    listedOnce.current = true;
    hidden.current = false;
    const fresh = unseenRolls(seen.current, listed.value, userId);
    for (const roll of listed.value) seen.current.add(roll.id);
    const toThrow = quiet ? [] : fresh;
    const open = toThrow.filter(isOpen);
    const sealed = toThrow.filter((roll) => !isOpen(roll) && mayReadSecret(roll, userId, isGm));
    const held = new Set(
      [...(flyingRef.current ? [stageRef.current as Throw] : []), ...queueRef.current].map(
        (thrown) => thrown.logged.id,
      ),
    );
    for (const roll of [...open, ...sealed]) held.add(roll.id);
    setLog((rolls) =>
      mergeTableLog(
        rolls,
        listed.value.filter((roll) => !held.has(roll.id)),
        userId,
      ),
    );
    enqueue(open.map((roll) => ({ shown: roll, logged: roll })));
    const unread = listed.value.filter(
      (roll) => !secretsRef.current[roll.id] && mayReadSecret(roll, userId, isGm),
    );
    for (const roll of unread) {
      const secret = await dice.readSecret(roll.id);
      const read = secret.ok ? secret.value : null;
      if (!read) {
        if (sealed.includes(roll)) land({ logged: roll });
        continue;
      }
      if (held.has(roll.id)) {
        if (sealed.includes(roll)) {
          enqueue([{ shown: { ...roll, result: read.result }, logged: roll, secret: read }]);
        }
        continue;
      }
      secretsRef.current = { ...secretsRef.current, [roll.id]: read };
      setSecrets(secretsRef.current);
    }
  };
  useEffect(() => {
    refreshLog();
  }, [campaignId, isGm]);
  const link = useLiveRefresh(campaignId, isNoticeOf('rolls'), refreshLog);
  useRefreshWhileVisible(refreshLog, askEvery(link, LOG_REFRESH_MS));
  useEffect(() => {
    const note = () => {
      if (document.hidden) hidden.current = true;
    };
    document.addEventListener('visibilitychange', note);
    return () => document.removeEventListener('visibilitychange', note);
  }, []);
  // A roll that came while a die was in the air is read once the die has landed.
  useEffect(() => {
    if (phase !== 'idle' || !missedLog.current) return;
    missedLog.current = false;
    refreshLog();
  }, [phase]);

  // The throws of others wait for the own die: only a roll of this person locks the tray.
  useEffect(() => {
    const [next, ...rest] = queue;
    if (!animates || phase !== 'idle' || flying || !next) return;
    flyingRef.current = true;
    queueRef.current = rest;
    setStage(next);
    setFlying(true);
    setQueue(rest);
  }, [queue, flying, phase, animates]);

  // The board went out of sight with a die in the air: what was thrown goes to the log as it is.
  useEffect(() => {
    if (animates) return;
    if (phase === 'animating') settle(stageRef.current as Throw);
    if (flyingRef.current || queueRef.current.length > 0) dropSpectating();
  }, [animates, phase, flying, queue]);

  const settle = (thrown: Landing) => {
    land(thrown);
    setPhase('idle');
    record.refresh();
  };

  // Only a die on the stage lands, so there is a throw whenever this runs.
  const landed = () => {
    const done = stage as Throw;
    if (phase === 'animating') {
      settle(done);
      return;
    }
    land(done);
    flyingRef.current = false;
    setFlying(false);
  };

  const thrown = phase === 'waiting' ? null : stage;
  const colorOf = (roll: RollMessage | undefined) => {
    if (!roll || roll.source === 'ai') return null;
    return roll.actorId === userId ? dieColor : (colors[roll.actorId] ?? null);
  };

  const die = (tokens: readonly BoardToken[]) => (
    <DieStage
      overlay
      roll={thrown?.shown ?? null}
      waiting={phase === 'waiting'}
      waitingSides={shakeSides}
      waitingColor={dieColor}
      color={colorOf(thrown?.logged)}
      piece={rollerPiece(
        { actorId: thrown?.shown.actorId ?? userId, actorTokenId: thrown?.shown.actorTokenId },
        tokens,
        seats,
      )}
      onSettled={landed}
    />
  );

  // A sealed roll is thrown only for the person who may read it, with the face from the secret; the
  // log keeps the sealed card until it lands, and everyone else only ever sees that card.
  const keepSealed = async (roll: RollMessage) => {
    const secret = await dice.readSecret(roll.id);
    const read = secret.ok ? secret.value : null;
    if (!read || !animates) {
      settle({ logged: roll, ...(read ? { secret: read } : {}) });
      return;
    }
    setStage({ shown: { ...roll, result: read.result }, logged: roll, secret: read });
    setPhase('animating');
  };

  const reveal = async (roll: RollMessage) => {
    setRevealError(null);
    const revealed = await dice.reveal(roll.id);
    if (revealed.ok) {
      setLog((rolls) => rolls.map((known) => (known.id === roll.id ? revealed.value : known)));
    } else {
      setRevealError(diceErrorMessage(revealed.error));
    }
  };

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
    <CombatPanel
      combat={shown}
      tokens={boardTokens}
      whole={viewerOfTable === GM_VIEWER}
      speakers={speakers}
    />
  );

  const arrive = (boardId: string) =>
    setArrival((last) => ({ boardId, seq: (last?.seq ?? 0) + 1 }));

  const header = (
    <TableHeader campaignId={quick ? null : campaignId}>
      {isGm ? (
        <CombatControls combat={combat} tokens={boardTokens} whole={viewerOfTable === GM_VIEWER} />
      ) : null}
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
      {isGm && !quick ? (
        <SceneBar campaignId={campaignId} gmMode={gmMode} boards={boards} onArrived={arrive} />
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
            overlay={
              boardVisible
                ? withEffects(die, {
                    fresh: record.fresh,
                    asGm: viewerOfTable === GM_VIEWER,
                    held: phase !== 'idle' || flying || queue.length > 0,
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
              log={record}
              userId={userId}
              whoOf={whoOfActor}
              speakers={speakers}
              asGm={viewerOfTable === GM_VIEWER}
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
                    disabled={phase !== 'idle'}
                    onStart={(spec) => {
                      dropSpectating();
                      setStage(null);
                      setShakeSides(firstSides(spec));
                      setPhase('waiting');
                    }}
                    onResult={(roll) => {
                      if (roll.source === 'physical') {
                        // Real dice have nothing to throw: the log card is the whole answer.
                        setStage(null);
                        settle({ logged: roll });
                      } else if (isOpen(roll) && animates) {
                        setStage({ shown: roll, logged: roll });
                        setPhase('animating');
                      } else if (isOpen(roll)) {
                        setStage(null);
                        settle({ logged: roll });
                      } else {
                        setStage(null);
                        keepSealed(roll);
                      }
                    }}
                    onFail={() => {
                      setStage(null);
                      setPhase('idle');
                    }}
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
                    {revealError ? (
                      <p class="form-error" role="alert">
                        {revealError}
                      </p>
                    ) : null}
                    <RollLog
                      rolls={log}
                      whoOf={whoOf}
                      secrets={secrets}
                      isGm={isGm}
                      onReveal={reveal}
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
        <TableHeader campaignId={null} />
        <p class="panel" role="alert">
          {error}
        </p>
      </>
    );
  }
  if (!campaignId) {
    return (
      <>
        <TableHeader campaignId={null} />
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
