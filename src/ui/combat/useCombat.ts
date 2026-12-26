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

export type TurnActs = Pick<CombatState, 'act' | 'endTurn' | 'error'>;

export type CombatState = {
  /** Null when there is no combat or the function does not answer. */
  view: CombatView | null;
  error: string | null;
  busy: boolean;
  endTurn(): Promise<void>;
  /** Repeating it after an unanswered failure is done only once. Null when the server did not answer or nothing was asked; see `error`. */
  act(tokenId: string, act: Act): Promise<Acted | null>;
  /** Fails into `error`. */
  holdReaction(tokenId: string, hold: boolean): Promise<void>;
  /** Resolves to what went wrong in Spanish, or null. */
  start(request: Omit<StartRequest, 'campaignId'>): Promise<string | null>;
  /** Resolves to what went wrong in Spanish, or null. */
  end(): Promise<string | null>;
};

/**
 * Nothing is asked until the viewer is known, one request at a time. If the function fails, the table has no combat.
 * `onTurnPassed` is called after this screen starts a combat or ends a turn.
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
