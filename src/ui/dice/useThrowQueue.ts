import { useEffect, useRef, useState } from 'preact/hooks';
import { mainDie } from '../../application/dice/dieScene';
import { diceErrorMessage } from '../../application/dice/messages';
import { firstSides } from '../../application/dice/quickRolls';
import {
  isOpen,
  type OpenRoll,
  type RollMessage,
  type RollSecret,
} from '../../application/dice/RollMessage';
import { mergeTableLog } from '../../application/dice/tableLog';
import { dieSound, playAll } from '../../application/effects/soundCues';
import { useServices } from '../services/ServicesProvider';
import { useEffectSettings } from '../table/useEffectSettings';

export type Phase = 'idle' | 'waiting' | 'animating';

/** A die to throw: what it shows, what goes to the log once it lands, and the secret that comes with it. */
export type Throw = {
  shown: OpenRoll;
  logged: RollMessage;
  secret?: RollSecret;
  /** The d20 of an attack, thrown from its line: the blow of its scene sounds after it. */
  attack?: true;
};

/** What lands in the log when a die has landed. */
export type Landing = Pick<Throw, 'logged' | 'secret'>;

type Options = {
  userId: string;
  /** Dice are thrown only where the board shows them; elsewhere the result goes straight to the log. */
  animates: boolean;
  /** One of this person's own dice has landed. */
  onSettled(): void;
};

/**
 * The dice of a table that wait to be thrown, the one in the air and the log they land in: the own
 * roll of this person, which locks the tray, and what others threw, which waits for it and goes to
 * the log at once when the board goes out of sight.
 */
export function useThrowQueue({ userId, animates, onSettled }: Options) {
  const { dice, sound } = useServices();
  const { settings } = useEffectSettings();
  const [phase, setPhase] = useState<Phase>('idle');
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const [shakeSides, setShakeSides] = useState(20);
  // What the stage plays, and keeps showing once it has landed until it fades or the next one comes.
  const [stage, setStage] = useState<Throw | null>(null);
  const stageRef = useRef(stage);
  stageRef.current = stage;
  // A throw made for others is in the air: it is not in the log yet.
  const [flying, setFlying] = useState(false);
  const flyingRef = useRef(flying);
  flyingRef.current = flying;
  const [queue, setQueue] = useState<readonly Throw[]>([]);
  const queueRef = useRef(queue);
  queueRef.current = queue;
  const [log, setLog] = useState<readonly RollMessage[]>([]);
  const [secrets, setSecrets] = useState<Readonly<Record<string, RollSecret>>>({});
  const secretsRef = useRef<Readonly<Record<string, RollSecret>>>({});
  const [revealError, setRevealError] = useState<string | null>(null);

  const keep = (rollId: string, secret: RollSecret) => {
    secretsRef.current = { ...secretsRef.current, [rollId]: secret };
    setSecrets(secretsRef.current);
  };

  const land = ({ logged, secret }: Landing) => {
    if (secret) keep(logged.id, secret);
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

  const settle = (thrown: Landing) => {
    land(thrown);
    setPhase('idle');
    onSettled();
  };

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

  // A natural 20 of an attack is left to the critical blow of its scene, which sounds right after.
  const hear = ({ shown, attack }: Throw) => {
    const main = mainDie(shown.result.dice);
    if (!main || (attack && main.value === 20)) return;
    playAll(sound, dieSound(main.sides, main.value, settings));
  };

  // Only a die on the stage lands, so there is a throw whenever this runs.
  const landed = () => {
    const done = stage as Throw;
    hear(done);
    if (phase === 'animating') {
      settle(done);
      return;
    }
    land(done);
    flyingRef.current = false;
    setFlying(false);
  };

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

  const tray = {
    disabled: phase !== 'idle',
    onStart(spec: string) {
      dropSpectating();
      setStage(null);
      setShakeSides(firstSides(spec));
      setPhase('waiting');
    },
    onResult(roll: RollMessage) {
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
    },
    onFail() {
      setStage(null);
      setPhase('idle');
    },
  };

  return {
    tray,
    log,
    setLog,
    secrets,
    secretsRef,
    keep,
    land,
    enqueue,
    reveal,
    revealError,
    landed,
    phase,
    phaseRef,
    shakeSides,
    /** What the stage plays; nothing while the own roll waits for the server. */
    thrown: phase === 'waiting' ? null : stage,
    /** A die is in the air, or one waits, so a scene of the board waits too. */
    busy: phase !== 'idle' || flying || queue.length > 0,
    /** The ids of the throws of others that are in the air or wait for their turn: they are not in the log yet. */
    inFlight(): string[] {
      const thrown = flyingRef.current ? [stageRef.current as Throw] : [];
      return [...thrown, ...queueRef.current].map((one) => one.logged.id);
    },
  };
}
