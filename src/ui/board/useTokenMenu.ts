import { useEffect, useReducer, useState } from 'preact/hooks';
import type { ViewAnswer } from '../../application/board/BoardGateway';
import { type MenuAction, menuReducer } from '../../application/board/table/menuState';
import { withRouteEntry } from '../../application/board/table/routeMarking';
import { sendChange } from '../../application/board/table/tableActions';
import {
  type BarForm,
  type BarStep,
  type BarsOutcome,
  barAmountCommand,
  barAmountFormOf,
  barEditCommand,
  barFormOf,
  type TypedBar,
} from '../../application/board/table/tokenBarsMenu';
import {
  type BorderCommand,
  type BorderForm,
  borderCommand,
  borderFormOf,
} from '../../application/board/table/tokenBorderMenu';
import {
  type ConditionsForm,
  conditionsCommand,
  conditionsFormOf,
  type TypedConditions,
} from '../../application/board/table/tokenConditionsMenu';
import {
  type AmountForm,
  asksHp,
  type HpOutcome,
  hpCommand,
  hpFormOf,
} from '../../application/board/table/tokenHp';
import {
  ATTACK_WITH_STEP,
  type CoverStep,
  coverCommand,
  type DisguiseCommand,
  entriesOf,
  leaveNotice,
  type MenuEntry,
  type MenuStep,
  type PatchCommand,
  renameCommand,
  SAVE_WITH_STEP,
  type ServerCommand,
  seatPeople,
  type TypedCover,
} from '../../application/board/table/tokenMenu';
import type { Seat } from '../../application/campaign/CampaignSeats';
import type { CombatView } from '../../application/combat/CombatGateway';
import { inTurnIds } from '../../application/combat/turnOfCombat';
import type { BoardToken } from '../../domain/board/BoardToken';
import type { GridMap } from '../../domain/board/GridMap';
import type { DistanceUnit } from '../../domain/campaign/distanceUnit';
import type { ActsRequest } from '../combat/acts/ActsPanel';
import type { TurnActs } from '../combat/useCombat';
import { useServices } from '../services/ServicesProvider';
import type { useAreaPicker } from './useAreaPicker';
import type { useRouteMarker } from './useRouteMarker';
import type { TableControl } from './useTableControl';

type Inputs = {
  boardId: string;
  view: ViewAnswer;
  map: GridMap;
  unit: DistanceUnit;
  combat: CombatView | null;
  turnActs: TurnActs | null;
  seats: readonly Seat[];
  userId: string;
  isGm: boolean;
  control: TableControl;
  route: ReturnType<typeof useRouteMarker>;
  area: ReturnType<typeof useAreaPicker>;
  focusMap(): void;
  onSheet(token: BoardToken): void;
};

export type OpenMenu = {
  token: BoardToken;
  step: MenuStep;
  entries: MenuEntry[];
  /** At the step that takes a token out of the party. */
  notice: string | null;
  choose(entry: MenuEntry): void;
  rename(typed: string): void;
  disguise(typed: TypedCover): void;
  /** Null at any other step. */
  amountForm: AmountForm | null;
  amount(typed: { amount: string; max: string }): void;
  barForm: BarForm | null;
  bar(typed: TypedBar): void;
  borderForm: BorderForm | null;
  /** Null is the colour of the side. */
  border(color: string | null): void;
  conditionsForm: ConditionsForm | null;
  conditions(typed: TypedConditions): void;
  acts: ActsRequest | null;
};

type Outcome = HpOutcome | BarsOutcome | BorderCommand | PatchCommand | DisguiseCommand | null;

export function useTokenMenu({
  boardId,
  view,
  map,
  unit,
  combat,
  turnActs,
  seats,
  userId,
  isGm,
  control,
  route,
  area,
  focusMap,
  onSheet,
}: Inputs) {
  const { board: gateway } = useServices();
  const [menu, steer] = useReducer(menuReducer, null);
  const [formError, setFormError] = useState<string | null>(null);

  function openOn(token: BoardToken) {
    if (isGm) control.select(token.id);
    setFormError(null);
    steer({ type: 'open', tokenId: token.id });
  }

  function dismiss() {
    steer({ type: 'close' });
    focusMap();
  }

  function back() {
    if (area.picking) return;
    const action: MenuAction = { type: 'back' };
    steer(action);
    if (menuReducer(menu, action) === null) focusMap();
  }

  function run(token: BoardToken, command: ServerCommand) {
    dismiss();
    return control.act(null, () => sendChange(gateway, boardId, view.version, token.id, command));
  }

  /** Sends it, asks again with the problem, or closes the menu when nothing changes. */
  function finish(token: BoardToken, outcome: Outcome) {
    if (control.busy()) return;
    if (outcome === null) dismiss();
    else if (outcome.kind === 'invalid') setFormError(outcome.message);
    else run(token, outcome);
  }

  function choose(token: BoardToken, { command }: MenuEntry) {
    if (control.busy()) return;
    if (command.kind === 'step') {
      setFormError(null);
      steer({ type: 'go', step: command.step });
    } else if (command.kind === 'route') {
      dismiss();
      route.begin(token);
    } else if (command.kind === 'sheet') {
      dismiss();
      onSheet(token);
    } else if (command.kind === 'endTurn') {
      dismiss();
      (turnActs as TurnActs).endTurn();
    } else run(token, command);
  }

  function actsOf(token: BoardToken, step: MenuStep): ActsRequest | null {
    if (step !== ATTACK_WITH_STEP && step !== SAVE_WITH_STEP) return null;
    const { act: send, error } = turnActs as TurnActs;
    return {
      kind: step === ATTACK_WITH_STEP ? 'attack' : 'save',
      token,
      tokens: view.tokens,
      unit,
      map,
      area: { picking: area.picking, begin: area.begin },
      error,
      async run(act, describe) {
        const done = await send(token.id, act);
        if (done === null) return;
        dismiss();
        control.say(describe(done));
      },
      onCancel: back,
    };
  }

  function menuOf(token: BoardToken, step: MenuStep): OpenMenu {
    const mayAct = turnActs !== null && inTurnIds(combat).includes(token.id);
    const entries = entriesOf(step, token, seatPeople(seats), view.tokens, isGm, userId, mayAct);
    return {
      token,
      step,
      entries: withRouteEntry(entries, token, route.patrols),
      notice: typeof step === 'object' && 'leave' in step ? leaveNotice(token) : null,
      acts: actsOf(token, step),
      amountForm: hpFormOf(token, step, formError) ?? barAmountFormOf(token, step, formError),
      barForm: barFormOf(token, step, formError),
      borderForm: borderFormOf(token, step),
      conditionsForm: conditionsFormOf(token, step),
      choose: (entry) => choose(token, entry),
      amount: (typed) =>
        finish(
          token,
          asksHp(step)
            ? hpCommand(token, step.hp, typed)
            : barAmountCommand(token, step as BarStep, typed),
        ),
      bar: (typed) => finish(token, barEditCommand(token, step as BarStep, typed)),
      border: (color) => finish(token, borderCommand(token, color)),
      conditions: (typed) => finish(token, conditionsCommand(token, typed)),
      rename: (typed) => finish(token, renameCommand(token, typed)),
      disguise: (typed) => finish(token, coverCommand(token, (step as CoverStep).cover, typed)),
    };
  }

  const token = menu ? view.tokens.find(({ id }) => id === menu.tokenId) : undefined;
  const open = menu && token ? menuOf(token, menu.step) : null;
  const gone = open === null;
  const dropArea = area.drop;
  useEffect(() => {
    if (gone) dropArea();
  }, [gone, dropArea]);

  return { open, openOn, back, dismiss, run };
}
