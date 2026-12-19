import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import type {
  Act,
  Acted,
  CombatResult,
  CombatView,
  StartRequest,
} from '../../application/combat/CombatGateway';
import { combatErrorText, currentEntry } from '../../application/combat/combatTexts';
import { type KeptKey, keptAfter, keyFor } from '../../application/combat/requestKeys';
import { askEvery } from '../../application/table/noticeRules';
import type { TableNotice } from '../../application/table/TableEvents';
import { useLiveRefresh } from '../board/useLiveRefresh';
import { useRefreshWhileVisible } from '../board/useRefreshWhileVisible';
import { useServices } from '../services/ServicesProvider';

const REFRESH_MS = 5000;

const movesCombat = (notice: TableNotice): boolean =>
  notice.kind === 'combat' || notice.kind === 'board';

/** What the menu of a creature in turn asks of the combat: to act with it, and to end its turn. */
export type TurnActs = Pick<CombatState, 'act' | 'endTurn' | 'error'>;

export type CombatState = {
  /** The combat as the viewer is told it, or null when there is none or the function does not answer. */
  view: CombatView | null;
  /** The text of what went wrong with the last thing the person asked for, if anything. */
  error: string | null;
  /** True while an act or the end of a turn is on its way. */
  busy: boolean;
  endTurn(): Promise<void>;
  /**
   * Asks that the creature `tokenId` of the slot in turn does `act`. Asking the same again after a failure that
   * leaves it unknown (no answer) repeats the request, so it is done once; a new act is a new request. Gives what
   * the server answered, or null when it did not or nothing was asked; the reason is then in `error`.
   */
  act(tokenId: string, act: Act): Promise<Acted | null>;
  /** Keeps the reaction of a creature of the order for something else, or stops, whenever it is the person's to decide; the reason is in `error` when it fails. */
  holdReaction(tokenId: string, hold: boolean): Promise<void>;
  /** Starts a combat; says in Spanish what went wrong, or null when it started. */
  start(request: Omit<StartRequest, 'campaignId'>): Promise<string | null>;
  /** Ends the combat; says in Spanish what went wrong, or null when it ended. */
  end(): Promise<string | null>;
};

/**
 * The combat of the table as `viewer` is told it (nothing is asked until the viewer is known), kept fresh by the notices of the table and by asking now and
 * then. One request is in flight at a time, and what it answers for a viewer the person has left is dropped.
 * Where the function fails or is not deployed yet the table goes on as if there were no combat, with nothing on screen.
 * `onTurnPassed` is called when this screen started the combat or ended a turn, so that it asks for the next one at once.
 */
export function useCombat(
  campaignId: string,
  viewer: string | null,
  onTurnPassed: () => void = () => {},
  newKey: () => string = () => crypto.randomUUID(),
): CombatState {
  const { combat } = useServices();
  const [view, setView] = useState<CombatView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const viewerRef = useRef(viewer);
  viewerRef.current = viewer;
  const viewRef = useRef(view);
  const flying = useRef(false);
  const again = useRef(false);
  const alive = useRef(true);
  const key = useRef<{ round: number; position: number; value: string } | null>(null);
  const actKey = useRef<KeptKey | null>(null);

  const load = useCallback(async () => {
    if (flying.current) {
      again.current = true;
      return;
    }
    flying.current = true;
    try {
      do {
        again.current = false;
        const asked = viewerRef.current;
        if (asked === null) return;
        const answer = await combat.view(campaignId, asked);
        if (!alive.current) return;
        if (answer.ok && asked === viewerRef.current) {
          viewRef.current = answer.value;
          setView(answer.value);
        }
      } while (again.current);
    } finally {
      flying.current = false;
    }
  }, [combat, campaignId]);

  useEffect(() => {
    alive.current = true;
    load();
    return () => {
      alive.current = false;
    };
  }, [load, viewer]);
  const link = useLiveRefresh(campaignId, movesCombat, load);
  useRefreshWhileVisible(load, askEvery(link, REFRESH_MS));

  const endTurn = async () => {
    const shown = viewRef.current;
    const current = shown === null ? null : currentEntry(shown);
    if (busy || shown === null || current === null) return;
    const { round } = shown;
    const { position } = current;
    const kept = key.current;
    key.current =
      kept?.round === round && kept.position === position
        ? kept
        : { round, position, value: newKey() };
    setBusy(true);
    setError(null);
    const done = await combat.endTurn({
      campaignId,
      requestKey: key.current.value,
      round,
      position,
    });
    if (!alive.current) return;
    setBusy(false);
    if (done.ok) {
      key.current = null;
      onTurnPassed();
    } else setError(combatErrorText(done.error));
    await load();
  };

  const act = async (tokenId: string, what: Act): Promise<Acted | null> => {
    if (busy) return null;
    const asked = keyFor(actKey.current, JSON.stringify([tokenId, what]), newKey);
    actKey.current = asked;
    setBusy(true);
    setError(null);
    const done = await combat.act({
      campaignId,
      requestKey: asked.value,
      tokenId,
      act: what,
    });
    if (!alive.current) return null;
    setBusy(false);
    actKey.current = keptAfter(asked, done);
    if (!done.ok) setError(combatErrorText(done.error));
    await load();
    return done.ok ? done.value : null;
  };

  const settled = async (done: CombatResult<unknown>) => {
    if (!done.ok) return combatErrorText(done.error);
    await load();
    return null;
  };

  const holdReaction = async (tokenId: string, hold: boolean) => {
    setError(null);
    const done = await combat.holdReaction({ campaignId, tokenId, hold });
    if (!alive.current) return;
    if (!done.ok) setError(combatErrorText(done.error));
    await load();
  };

  return {
    view,
    error,
    busy,
    endTurn,
    act,
    holdReaction,
    start: async (request) => {
      const done = await combat.start({ campaignId, ...request });
      if (done.ok) onTurnPassed();
      return settled(done);
    },
    end: async () => settled(await combat.end(campaignId)),
  };
}
