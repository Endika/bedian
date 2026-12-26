import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { isOpen, type OpenRoll, type RollMessage } from '../../application/dice/RollMessage';
import { mayReadSecret, mergeTableLog, unseenRolls } from '../../application/dice/tableLog';
import {
  claimsOf,
  type DieClaim,
  fateOf,
  type Standing,
  showsNatural,
} from '../../application/effects/combatDice';
import type { GameEvent } from '../../application/gamelog/GameEvent';
import { askEvery, isNoticeOf } from '../../application/table/noticeRules';
import { useLiveRefresh } from '../board/useLiveRefresh';
import { useRefreshWhileVisible } from '../board/useRefreshWhileVisible';
import { useServices } from '../services/ServicesProvider';
import { useThrowQueue } from './useThrowQueue';

const LOG_REFRESH_MS = 5000;

/** How long a roll of a fight waits for its line, and a line for its roll. */
const MATCH_WAIT_MS = 800;

type Options = {
  campaignId: string;
  userId: string;
  isGm: boolean;
  /** Dice are thrown only where the board shows them; elsewhere the result goes straight to the log. */
  animates: boolean;
  events: readonly GameEvent[];
  fresh: readonly GameEvent[];
  asGm: boolean;
  fighting: boolean;
  /** Keyed by the roll of their attack. */
  waiting: ReadonlySet<string>;
  onSettled(): void;
};

type ToThrow = { roll: RollMessage; die?: DieClaim };

const shownAs = (roll: OpenRoll, die?: DieClaim): OpenRoll =>
  die ? { ...roll, actorTokenId: die.tokenId } : roll;

/**
 * Others' rolls are thrown from the same seed; the d20 of an attack is thrown from its line,
 * so everybody who may read the line sees the same die land.
 */
export function useTableRolls({
  campaignId,
  userId,
  isGm,
  animates,
  events,
  fresh,
  asGm,
  fighting,
  waiting,
  onSettled,
}: Options) {
  const { dice } = useServices();
  const queue = useThrowQueue({ userId, animates, onSettled });
  const { phaseRef, enqueue, land, inFlight, keep, secretsRef, setLog } = queue;
  const [colors, setColors] = useState<Readonly<Record<string, string>>>({});
  const seen = useRef(new Set<string>());
  const hidden = useRef(false);
  const listedOnce = useRef(false);
  const missedLog = useRef(false);
  const pending = useRef(new Map<string, { roll: RollMessage; since: number }>());
  // The die of an attack is owed until it is in the queue.
  const delivering = useRef(new Set<string>());
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const [gaveUp, setGaveUp] = useState<ReadonlySet<string>>(new Set());
  const timed = useRef(new Set<string>());

  const claims = useMemo(
    () => claimsOf(events, new Set(fresh.map(({ seq }) => seq)), asGm),
    [events, fresh, asGm],
  );
  const latest = useRef({ claims, fighting, waiting, isGm });
  latest.current = { claims, fighting, waiting, isGm };

  // A line may promise a die whose roll has not been listed yet.
  const owed = animates
    ? [...claims.attacks]
        .filter(
          ([id, claim]) =>
            claim.fresh &&
            claim.die !== null &&
            (!seen.current.has(id) || pending.current.has(id) || delivering.current.has(id)) &&
            !gaveUp.has(id),
        )
        .map(([id]) => id)
    : [];

  const standing = (roll: RollMessage, expired: boolean): Standing => ({
    userId,
    isGm: latest.current.isGm,
    fighting: latest.current.fighting,
    expired,
    crowded: [...latest.current.waiting].some((id) => id !== roll.id),
  });

  const deliver = async (throws: readonly ToThrow[]) => {
    const open = throws.filter((one): one is { roll: OpenRoll; die?: DieClaim } =>
      isOpen(one.roll),
    );
    enqueue(
      open.map(({ roll, die }) => ({
        shown: shownAs(roll, die),
        logged: roll,
        ...(die ? { attack: true as const } : {}),
      })),
    );
    for (const { roll } of open) delivering.current.delete(roll.id);
    for (const { roll, die } of throws.filter((one) => !isOpen(one.roll))) {
      const secret = await dice.readSecret(roll.id);
      const read = secret.ok ? secret.value : null;
      if (!read) {
        land({ logged: roll });
      } else if (die && !showsNatural(read.result, die.natural)) {
        land({ logged: roll, secret: read });
      } else {
        const shown = shownAs({ ...roll, result: read.result }, die);
        enqueue([{ shown, logged: roll, secret: read, ...(die ? { attack: true as const } : {}) }]);
      }
      delivering.current.delete(roll.id);
    }
  };

  const learn = async (rolls: readonly RollMessage[]) => {
    for (const roll of rolls) {
      if (secretsRef.current[roll.id] || !mayReadSecret(roll, userId, isGm)) continue;
      const secret = await dice.readSecret(roll.id);
      if (secret.ok && secret.value) keep(roll.id, secret.value);
    }
  };

  const sort = (rolls: readonly RollMessage[]) => {
    const now = Date.now();
    const throws: ToThrow[] = [];
    const logged: RollMessage[] = [];
    const send = (one: ToThrow) => {
      delivering.current.add(one.roll.id);
      throws.push(one);
    };
    for (const roll of rolls) {
      const since = pending.current.get(roll.id)?.since ?? now;
      const fate = fateOf(
        roll,
        latest.current.claims,
        standing(roll, now - since >= MATCH_WAIT_MS),
      );
      if (fate.kind === 'wait') {
        pending.current.set(roll.id, { roll, since });
        continue;
      }
      pending.current.delete(roll.id);
      if (fate.kind === 'die') send({ roll, die: fate.die });
      else if (fate.kind === 'free' && (isOpen(roll) || mayReadSecret(roll, userId, isGm))) {
        send({ roll });
      } else logged.push(roll);
    }
    return { throws, logged };
  };

  const later = (run: () => void, ms: number) => {
    const timer = setTimeout(() => {
      timers.current.delete(timer);
      run();
    }, ms);
    timers.current.add(timer);
  };

  const settleWaiting = async () => {
    const { throws, logged } = sort([...pending.current.values()].map(({ roll }) => roll));
    for (const roll of logged) land({ logged: roll });
    await deliver(throws);
    await learn(logged);
  };

  // The list waits while this person's die is in the air, or the log would show the result before it lands.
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
    // The first listing is history and a hidden tab missed the throws: both only log.
    const quiet = !listedOnce.current || hidden.current;
    listedOnce.current = true;
    hidden.current = false;
    const unseen = quiet ? [] : unseenRolls(seen.current, listed.value);
    for (const roll of listed.value) seen.current.add(roll.id);
    const { throws } = sort(unseen);
    if (pending.current.size > 0) later(settleWaiting, MATCH_WAIT_MS);
    const held = new Set([
      ...inFlight(),
      ...throws.map(({ roll }) => roll.id),
      ...pending.current.keys(),
    ]);
    setLog((rolls) =>
      mergeTableLog(
        rolls,
        listed.value.filter((roll) => !held.has(roll.id)),
        userId,
      ),
    );
    await deliver(throws);
    await learn(listed.value.filter((roll) => !held.has(roll.id)));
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
  useEffect(() => {
    if (queue.phase !== 'idle' || !missedLog.current) return;
    missedLog.current = false;
    refreshLog();
  }, [queue.phase]);

  useEffect(() => {
    if (pending.current.size > 0) settleWaiting();
  }, [claims, fighting]);

  // A line that promises a missing roll asks for the rolls, and stops waiting after a while.
  const wanted = owed.join();
  useEffect(() => {
    if (owed.length === 0) return;
    refreshLog();
    for (const id of owed.filter((one) => !timed.current.has(one))) {
      timed.current.add(id);
      later(() => setGaveUp((held) => new Set([...held, id])), MATCH_WAIT_MS);
    }
  }, [wanted]);

  useEffect(
    () => () => {
      for (const timer of timers.current) clearTimeout(timer);
    },
    [],
  );

  return {
    tray: queue.tray,
    log: queue.log,
    secrets: queue.secrets,
    reveal: queue.reveal,
    revealError: queue.revealError,
    landed: queue.landed,
    phase: queue.phase,
    shakeSides: queue.shakeSides,
    thrown: queue.thrown,
    colors,
    held: queue.busy || owed.length > 0,
  };
}
