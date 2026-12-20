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

/** How long a roll of a fight waits for its line, and a line for its roll, before each goes its own way. */
const MATCH_WAIT_MS = 800;

type Options = {
  campaignId: string;
  userId: string;
  isGm: boolean;
  /** Dice are thrown only where the board shows them; elsewhere the result goes straight to the log. */
  animates: boolean;
  /** The lines of the record, and those that came while the person was looking. */
  events: readonly GameEvent[];
  fresh: readonly GameEvent[];
  /** Whether the person looks from the game master's place. */
  asGm: boolean;
  /** There is a fight at the table. */
  fighting: boolean;
  /** The scenes of the board that wait to be told, by the roll of their attack. */
  waiting: ReadonlySet<string>;
  /** One of this person's own dice has landed. */
  onSettled(): void;
};

/** A roll to throw, and the die its line gives it when it is the d20 of an attack. */
type ToThrow = { roll: RollMessage; die?: DieClaim };

const shownAs = (roll: OpenRoll, die?: DieClaim): OpenRoll =>
  die ? { ...roll, actorTokenId: die.tokenId } : roll;

/**
 * The rolls of a table: what the server lists, thrown for the table where the board shows it, and the
 * log they land in. What others rolled is thrown from the same seed; the d20 of an attack, whoever signs
 * it, is thrown from its line, so everybody who may read the line sees the same die land.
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
  // Rolls of a fight whose line has not come yet.
  const pending = useRef(new Map<string, { roll: RollMessage; since: number }>());
  // Rolls on their way to the air: the die of an attack is owed until it is in the queue.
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

  // The lines that promise a die whose roll has not been listed yet: the scene waits for it.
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

  // What this person may read of the sealed rolls that are not thrown is kept for the log.
  const learn = async (rolls: readonly RollMessage[]) => {
    for (const roll of rolls) {
      if (secretsRef.current[roll.id] || !mayReadSecret(roll, userId, isGm)) continue;
      const secret = await dice.readSecret(roll.id);
      if (secret.ok && secret.value) keep(roll.id, secret.value);
    }
  };

  // Where each roll goes: to the air, to the log, or to wait for the line that will tell what it is.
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
  // A roll that came while a die was in the air is read once the die has landed.
  useEffect(() => {
    if (queue.phase !== 'idle' || !missedLog.current) return;
    missedLog.current = false;
    refreshLog();
  }, [queue.phase]);

  // A line that comes tells what the rolls that wait are.
  useEffect(() => {
    if (pending.current.size > 0) settleWaiting();
  }, [claims, fighting]);

  // A line that promises a die whose roll is not here yet asks for the rolls, and gives up waiting for it after a while.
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
    /** A die is in the air or waits, or one is on its way: a scene of the board waits for it. */
    held: queue.busy || owed.length > 0,
  };
}
