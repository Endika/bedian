import type { RefObject } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { AttackChoice } from '../../application/combat/attackChoices';
import type { BarAction } from '../../application/combat/turnBar';
import type { Aim } from '../board/useTableControl';

/** Where the person is: none, choosing the attack, choosing the target of the one chosen, or whom a feature touches. */
export type Flow =
  | { step: 'attack' }
  | { step: 'target'; attack: AttackChoice }
  | { step: 'touch'; action: BarAction; touch: NonNullable<BarAction['touch']> }
  | null;

/** The steps of choosing an attack or whom a feature touches. Escape leaves them, and so does the end of the turn. */
export function useTurnFlow(
  acting: boolean,
  attackButton: RefObject<HTMLButtonElement | null>,
  onAim: (aim: Aim | null) => void,
) {
  const [flow, setFlow] = useState<Flow>(null);
  /** The creature of their own side that the person has been asked about: a second blow at it is sent. */
  const [sure, setSure] = useState<string | null>(null);
  const [amount, setAmount] = useState('');
  const aiming = flow?.step === 'target' || flow?.step === 'touch';
  /** What a creature picked on the board is for, set on every render while one is being chosen. */
  const choose = useRef<((tokenId: string) => void) | null>(null);

  const leave = () => {
    setSure(null);
    setFlow(null);
    attackButton.current?.focus();
  };

  useEffect(() => {
    if (!aiming) return;
    onAim({ pick: (tokenId) => (choose.current as (tokenId: string) => void)(tokenId) });
    return () => onAim(null);
  }, [aiming, onAim]);

  useEffect(() => {
    if (flow === null) return;
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      leave();
    };
    document.addEventListener('keydown', onEscape);
    return () => document.removeEventListener('keydown', onEscape);
  }, [flow === null]);

  useEffect(() => {
    if (!acting) setFlow(null);
  }, [acting]);

  return { flow, setFlow, sure, setSure, amount, setAmount, choose, leave };
}

export type TurnFlow = ReturnType<typeof useTurnFlow>;
