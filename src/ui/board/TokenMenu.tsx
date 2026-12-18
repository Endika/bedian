import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { MENU_WIDTH } from '../../application/board/table/menuPosition';
import { HP_MAX_ASK, type HpForm } from '../../application/board/table/tokenHp';
import { asksName, type MenuEntry, type MenuStep } from '../../application/board/table/tokenMenu';
import { MAX_LABEL_LENGTH } from '../../domain/board/GridMap';

type Props = {
  /** The name of the token, for those who cannot see which one the menu is of. */
  label: string;
  /** Where the menu opens, in pixels of the stage. */
  at: { left: number; top: number };
  step: MenuStep;
  entries: readonly MenuEntry[];
  /** What the step asks, for the one that asks before leaving the party. */
  notice: string | null;
  /** What the hit points step asks, or null at any other step. */
  hpForm: HpForm | null;
  onChoose(entry: MenuEntry): void;
  onRename(typed: string): void;
  onHp(typed: { amount: string; max: string }): void;
  /** Escape: back to the first step, or out of the menu from there. */
  onBack(): void;
  /** Tab or a press elsewhere: out of the menu. */
  onDismiss(): void;
};

/**
 * The menu of a token, opened where the game master pointed or beside the token. It holds the focus
 * while it is open and moves it with the arrows, one entry at a time as a menu does: Tab leaves it and
 * gives the focus back to the map, as Escape does. Renaming asks for the name in the same place, not in a window.
 */
export function TokenMenu({
  label,
  at,
  step,
  entries,
  notice,
  hpForm,
  onChoose,
  onRename,
  onHp,
  onBack,
  onDismiss,
}: Props) {
  const root = useRef<HTMLDivElement>(null);
  const [typed, setTyped] = useState(label);
  const [active, setActive] = useState(0);
  const [amount, setAmount] = useState('');
  const [max, setMax] = useState('');
  const asking = hpForm !== null;
  const latest = useRef({ onBack, onDismiss });
  latest.current = { onBack, onDismiss };
  const renaming = asksName(step);
  const covering = renaming && step !== 'rename';

  const opening = hpForm?.kind ?? null;
  const startAmount = hpForm?.amount ?? '';
  const startMax = hpForm?.max ?? '';
  useLayoutEffect(() => {
    setActive(0);
    setTyped(covering ? '' : label);
    setAmount(startAmount);
    setMax(startMax);
    const first = root.current?.querySelector<HTMLInputElement | HTMLButtonElement>(
      renaming || opening !== null ? 'input' : '[role="menuitem"]',
    );
    first?.focus();
    if (first instanceof HTMLInputElement) first.select();
  }, [step, renaming, covering, label, opening, startAmount, startMax]);

  useEffect(() => {
    const away = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) latest.current.onDismiss();
    };
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      latest.current.onBack();
    };
    document.addEventListener('pointerdown', away, true);
    document.addEventListener('keydown', onEscape);
    return () => {
      document.removeEventListener('pointerdown', away, true);
      document.removeEventListener('keydown', onEscape);
    };
  }, []);

  const goTo = (index: number) => {
    const items = root.current?.querySelectorAll<HTMLElement>('[role="menuitem"]');
    items?.[index]?.focus();
    setActive(index);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Tab') {
      event.preventDefault();
      onDismiss();
      return;
    }
    const last = entries.length - 1;
    const target =
      event.key === 'ArrowDown'
        ? (active + 1) % entries.length
        : event.key === 'ArrowUp'
          ? (active - 1 + entries.length) % entries.length
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? last
              : null;
    if (target !== null && !renaming && !asking) {
      event.preventDefault();
      goTo(target);
    }
  };

  return (
    <div
      ref={root}
      class="token-menu"
      style={{ left: `${at.left}px`, top: `${at.top}px`, width: `${MENU_WIDTH}px` }}
    >
      {hpForm ? (
        <form
          aria-label={`Puntos de golpe de ${label}`}
          onKeyDown={onKeyDown}
          onSubmit={(event) => {
            event.preventDefault();
            onHp({ amount, max });
          }}
        >
          <label>
            {hpForm.ask}
            <input
              type="text"
              inputMode="numeric"
              autocomplete="off"
              class="control"
              value={amount}
              maxLength={4}
              onInput={(event) => setAmount(event.currentTarget.value)}
            />
          </label>
          {hpForm.withMax ? (
            <label>
              {HP_MAX_ASK}
              <input
                type="text"
                inputMode="numeric"
                autocomplete="off"
                class="control"
                value={max}
                maxLength={4}
                onInput={(event) => setMax(event.currentTarget.value)}
              />
            </label>
          ) : null}
          {hpForm.error ? (
            <p class="token-menu-notice form-error" role="alert">
              {hpForm.error}
            </p>
          ) : null}
          <button type="submit" class="button">
            Aplicar
          </button>
          <button type="button" class="button button-quiet" onClick={onBack}>
            Cancelar
          </button>
        </form>
      ) : renaming ? (
        <form
          aria-label={`${covering ? 'Disfrazar' : 'Renombrar'} la ficha de ${label}`}
          onKeyDown={onKeyDown}
          onSubmit={(event) => {
            event.preventDefault();
            onRename(typed);
          }}
        >
          <label>
            {covering ? 'Nombre que verá el grupo' : 'Nombre nuevo'}
            <input
              type="text"
              class="control"
              value={typed}
              maxLength={MAX_LABEL_LENGTH}
              onInput={(event) => setTyped(event.currentTarget.value)}
            />
          </label>
          <button type="submit" class="button">
            Guardar
          </button>
          <button type="button" class="button button-quiet" onClick={onBack}>
            Cancelar
          </button>
        </form>
      ) : (
        <>
          {notice ? (
            <p id="token-menu-notice" class="token-menu-notice">
              {notice}
            </p>
          ) : null}
          <div
            role="menu"
            aria-label={`Ficha de ${label}`}
            aria-describedby={notice ? 'token-menu-notice' : undefined}
            onKeyDown={onKeyDown}
          >
            {entries.map((entry, index) => (
              <button
                key={entry.id}
                type="button"
                role="menuitem"
                tabIndex={index === active ? 0 : -1}
                class="token-menu-item"
                data-danger={entry.command.kind === 'remove' ? 'true' : undefined}
                onFocus={() => setActive(index)}
                onClick={() => onChoose(entry)}
              >
                {entry.label}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
