import { useEffect, useRef, useState } from 'preact/hooks';
import type { BoardSummary, ViewAnswer } from '../../application/board/BoardGateway';
import type { Point } from '../../application/board/editor/snapToEdge';
import type { Size, View } from '../../application/board/editor/viewport';
import type { BoardScene } from '../../application/board/table/boardScene';
import { cellOfPoint } from '../../application/board/table/cellAt';
import {
  type Clipboard,
  readClipboard,
  standingAfterCut,
  writeClipboard,
} from '../../application/board/table/clipboard';
import { formationOf } from '../../application/board/table/formation';
import {
  addIds,
  cellRectBetween,
  toggleId,
  tokensInRect,
} from '../../application/board/table/groupSelection';
import { movedBeyondSlop } from '../../application/board/table/hold';
import { sendPaste } from '../../application/board/table/pasteActions';
import { planPaste } from '../../application/board/table/pastePlan';
import {
  type Pasting,
  type PastingAction,
  pastingReducer,
} from '../../application/board/table/pasting';
import {
  chosenMessage,
  copiedMessage,
  cutMessage,
  NO_ROOM_MESSAGE,
  NOTHING_CHOSEN_MESSAGE,
  NOTHING_COPIED_MESSAGE,
  PASTING_CANCELLED_MESSAGE,
  pastingCellMessage,
  pastingMessage,
  tooManyChosenMessage,
  WHOLE_BOARD_MESSAGE,
} from '../../application/board/table/tableMessages';
import { tokenAt } from '../../application/board/table/tokenControl';
import { GM_VIEWER } from '../../application/board/table/viewpoints';
import { sessionStorageOrNull } from '../../application/shared/storage';
import { MAX_PASTED_TOKENS } from '../../domain/board/BoardToken';
import { FOOTPRINT_OF } from '../../domain/board/GridMap';
import { useServices } from '../services/ServicesProvider';
import type { TableControl } from './useTableControl';

type Inputs = {
  board: BoardSummary;
  campaignId: string;
  view: ViewAnswer;
  scene: BoardScene;
  isGm: boolean;
  seen: View;
  screen: Size;
  control: TableControl;
  /** Gives the keyboard back to the map. */
  focusMap(): void;
};

type Box = { x: number; y: number; width: number; height: number };
type Mark = { x: number; y: number; size: number };
type Dragging = { from: Point; tokenId: string | null; moved: boolean };

const NO_MARKS: readonly (Mark & { moved: boolean })[] = [];

/**
 * What the game master does with several tokens at once: chooses them (Shift and a click, a box with
 * Shift, or the choosing mode for a finger), copies or cuts them to a clipboard that lives in this tab
 * and nowhere else, and pastes them on a cell of the same board or another. Only the whole board is
 * worked on, as from any other point of view some tokens are missing.
 */
export function useGroupTools({
  board,
  campaignId,
  view,
  scene,
  isGm,
  seen,
  screen,
  control,
  focusMap,
}: Inputs) {
  const { board: gateway } = useServices();
  const [chosenIds, setChosenIds] = useState<string[]>([]);
  const [choosing, setChoosing] = useState(false);
  const [box, setBox] = useState<{ from: Point; to: Point } | null>(null);
  const [clipboard, setClipboard] = useState(() =>
    readClipboard(sessionStorageOrNull(), campaignId),
  );
  const [pasting, setPasting] = useState<Pasting | null>(null);
  const dragging = useRef<Dragging | null>(null);
  const wholeBoard = isGm && view.viewer === GM_VIEWER;

  const chosen = view.tokens.filter((token) => chosenIds.includes(token.id));
  const map = scene.map;

  useEffect(() => {
    if (!wholeBoard) {
      dragging.current = null;
      setBox(null);
    }
  }, [wholeBoard]);

  const keep = (next: Clipboard | null) => {
    setClipboard(next);
    writeClipboard(sessionStorageOrNull(), campaignId, next);
  };

  const choose = (ids: string[]) => {
    setChosenIds(ids);
    control.say(chosenMessage(ids.length));
  };

  /** The tokens to copy or cut, or why there are none: said to the person. */
  function tokensToKeep() {
    if (!wholeBoard) control.say(WHOLE_BOARD_MESSAGE);
    else if (chosen.length === 0) control.say(NOTHING_CHOSEN_MESSAGE);
    else if (chosen.length > MAX_PASTED_TOKENS) {
      control.say(tooManyChosenMessage(chosen.length, MAX_PASTED_TOKENS));
    } else return chosen;
    return null;
  }

  function copy() {
    const tokens = tokensToKeep();
    if (!tokens) return;
    keep({ formation: formationOf(tokens), cut: null });
    control.say(copiedMessage(tokens.length));
  }

  function cut() {
    const tokens = tokensToKeep();
    if (!tokens) return;
    keep({
      formation: formationOf(tokens),
      cut: { boardId: board.id, tokenIds: tokens.map((token) => token.id) },
    });
    control.say(cutMessage(tokens.length));
  }

  /** The tokens of this board that a paste must go around. */
  const standing = standingAfterCut(view.tokens, clipboard?.cut ?? null, board.id);

  /** What a paste with its corner where `at` says would do: the cell, and how many tokens must go elsewhere. */
  function whereItLands(at: Pasting) {
    const planned = planPaste(at.formation, at.corner, map, standing);
    return planned.ok ? pastingCellMessage(at.corner, planned.moved) : NO_ROOM_MESSAGE;
  }

  /** Moves what is being pasted, and says where it would land: only called while something is. */
  function movePasting(action: Exclude<PastingAction, { type: 'start' }>) {
    const next = pastingReducer(pasting, action) as Pasting;
    setPasting(next);
    control.say(whereItLands(next));
  }

  function startPasting() {
    if (!wholeBoard) return control.say(WHOLE_BOARD_MESSAGE);
    if (!clipboard) return control.say(NOTHING_COPIED_MESSAGE);
    setPasting(
      pastingReducer(null, {
        type: 'start',
        formation: clipboard.formation,
        view: seen,
        screen,
        map,
      }),
    );
    control.say(pastingMessage(clipboard.formation.length));
    focusMap();
  }

  function cancelPasting() {
    setPasting(null);
    control.say(PASTING_CANCELLED_MESSAGE);
  }

  /** Where the tokens being pasted would land, with the tokens of the board in the way. */
  const plan = pasting ? planPaste(pasting.formation, pasting.corner, map, standing) : null;

  async function confirmPasting() {
    if (!pasting || !clipboard || control.busy()) return;
    if (!wholeBoard) return control.say(WHOLE_BOARD_MESSAGE);
    if (!plan?.ok) return control.say(NO_ROOM_MESSAGE);
    const done = { pasted: false };
    await control.act(null, async () => {
      const outcome = await sendPaste(gateway, board.id, view.version, plan.spots, clipboard.cut);
      done.pasted = outcome.pasted;
      return outcome;
    });
    if (!done.pasted) return;
    setPasting(null);
    if (clipboard.cut) keep(null);
  }

  function toggleChosen() {
    if (!wholeBoard) return control.say(WHOLE_BOARD_MESSAGE);
    if (!control.selected) return control.say(NOTHING_CHOSEN_MESSAGE);
    choose(toggleId(chosenIds, control.selected.id));
  }

  function clearChosen() {
    choose([]);
  }

  function toggleChoosing() {
    setChoosing(!choosing);
  }

  /** Whether a press on the map chooses tokens instead of carrying one: with Shift, or in the choosing mode, on the whole board. */
  const takes = (shift: boolean) => wholeBoard && pasting === null && (shift || choosing);

  const pointer = {
    grab(point: Point) {
      const under = tokenAt(map.tokens, cellOfPoint(point, seen.cellPx));
      dragging.current = { from: point, tokenId: under?.id ?? null, moved: false };
      return true;
    },
    drag(point: Point) {
      const held = dragging.current;
      if (!held || (!held.moved && !movedBeyondSlop(held.from, point))) return;
      held.moved = true;
      setBox({ from: held.from, to: point });
    },
    drop(point: Point) {
      const held = dragging.current;
      dragging.current = null;
      setBox(null);
      if (held?.moved) {
        const found = tokensInRect(view.tokens, cellRectBetween(held.from, point, seen.cellPx));
        choose(
          addIds(
            chosenIds,
            found.map((token) => token.id),
          ),
        );
      } else if (held?.tokenId) choose(toggleId(chosenIds, held.tokenId));
    },
    cancel() {
      dragging.current = null;
      setBox(null);
    },
    /** Whether a choice is under way, so that the drag and the drop are its own. */
    busy: () => dragging.current !== null,
  };

  const marquee: Box | null = box && {
    x: Math.min(box.from.x, box.to.x) + seen.x,
    y: Math.min(box.from.y, box.to.y) + seen.y,
    width: Math.abs(box.to.x - box.from.x),
    height: Math.abs(box.to.y - box.from.y),
  };

  const marks: readonly (Mark & { id: string })[] = chosen;
  const landing: readonly (Mark & { moved: boolean })[] = plan?.ok
    ? plan.spots.map((spot) => ({
        ...spot.at,
        size: FOOTPRINT_OF[spot.token.category],
        moved: spot.moved,
      }))
    : NO_MARKS;

  return {
    chosen: marks,
    chosenCount: chosen.length,
    choosing,
    clipboard,
    pasting,
    landing,
    marquee,
    takes,
    pointer,
    copy,
    cut,
    startPasting,
    confirmPasting,
    cancelPasting,
    movePasting,
    toggleChosen,
    clearChosen,
    toggleChoosing,
  };
}
