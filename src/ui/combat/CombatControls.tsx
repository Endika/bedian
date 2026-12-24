import { useRef, useState } from 'preact/hooks';
import { START_COMBAT } from '../../application/combat/combatTexts';
import type { BoardToken } from '../../domain/board/BoardToken';
import { CombatEndDialog } from './CombatEndDialog';
import { CombatStartDialog } from './CombatStartDialog';
import type { CombatState } from './useCombat';

type Props = {
  combat: CombatState;
  /** The tokens of the board the game master looks at. */
  tokens: readonly BoardToken[];
  /** Whether the table is looked at as the game master. */
  whole: boolean;
};

/** For the game master, in the header of the table: the way to start a combat, or to end the one that is on. */
export function CombatControls({ combat, tokens, whole }: Props) {
  const [open, setOpen] = useState<'start' | 'end' | null>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const running = combat.view !== null;
  const close = () => {
    setOpen(null);
    opener.current?.focus();
  };
  const settled = async (run: () => Promise<string | null>) => {
    const failed = await run();
    if (failed === null) close();
    return failed;
  };
  return (
    <div class="combat-controls">
      <button
        type="button"
        class="button button-quiet"
        ref={opener}
        aria-haspopup="dialog"
        aria-expanded={open !== null}
        onClick={() => setOpen(running ? 'end' : 'start')}
      >
        {running ? (
          <>
            Fin <span class="narrow-hidden">del combate</span>
          </>
        ) : (
          START_COMBAT
        )}
      </button>
      {open === 'start' ? (
        <CombatStartDialog
          tokens={tokens}
          whole={whole}
          onStart={(request) => settled(() => combat.start(request))}
          onClose={close}
        />
      ) : null}
      {open === 'end' ? (
        <CombatEndDialog onEnd={() => settled(combat.end)} onClose={close} />
      ) : null}
    </div>
  );
}
