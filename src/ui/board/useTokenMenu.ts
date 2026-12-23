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
  /** What distances are shown in. */
  unit: DistanceUnit;
  /** The combat of the table: the creature in turn has more in its menu. */
  combat: CombatView | null;
  /** What the menu asks of the combat; none when the table has no combat to act in. */
  turnActs: TurnActs | null;
  seats: readonly Seat[];
  userId: string;
  isGm: boolean;
  control: TableControl;
  route: ReturnType<typeof useRouteMarker>;
  area: ReturnType<typeof useAreaPicker>;
  /** Gives the keyboard back to the map. */
  focusMap(): void;
  /** The person asked for the sheet of a token. */
  onSheet(token: BoardToken): void;
};

export type OpenMenu = {
  token: BoardToken;
  step: MenuStep;
  entries: MenuEntry[];
  /** What to know before choosing, at the step that takes a token out of the party. */
  notice: string | null;
  choose(entry: MenuEntry): void;
  rename(typed: string): void;
  /** Puts on the token the disguise typed, at the step that asks for it. */
  disguise(typed: TypedCover): void;
  /** What the hit points step or the step of spending from a bar asks, or null at any other step. */
  amountForm: AmountForm | null;
  amount(typed: { amount: string; max: string }): void;
  /** The bar the step of writing a bar asks for, or null at any other step. */
  barForm: BarForm | null;
  bar(typed: TypedBar): void;
  /** The colour of the border the step asks, or null at any other step. */
  borderForm: BorderForm | null;
  /** Sets the colour chosen, or null for the one of the side. */
  border(color: string | null): void;
  /** What the step of the conditions asks, or null at any other step. */
  conditionsForm: ConditionsForm | null;
  conditions(typed: TypedConditions): void;
  /** What the steps of attacking and of the saving throw ask, or null at any other step. */
  acts: ActsRequest | null;
};

type Outcome = HpOutcome | BarsOutcome | BorderCommand | PatchCommand | DisguiseCommand | null;

/** The menu of a token: the step it is at, what that step offers or asks, and what is sent when it is answered. */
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

  /** Leaves the menu and gives the keys back to the map. */
  function dismiss() {
    steer({ type: 'close' });
    focusMap();
  }

  /** Escape: back to the first step, or out of the menu from there. */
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

  /** Sends what a form came to, or says what is wrong with it and asks again, or leaves the menu when it changes nothing. */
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
