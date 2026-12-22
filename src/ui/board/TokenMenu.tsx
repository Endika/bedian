import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { MENU_WIDTH } from '../../application/board/table/menuPosition';
import type { BarForm, TypedBar } from '../../application/board/table/tokenBarsMenu';
import { type BorderForm, NEUTRAL_BORDER } from '../../application/board/table/tokenBorderMenu';
import type {
  ConditionsForm,
  TypedConditions,
} from '../../application/board/table/tokenConditionsMenu';
import { type AmountForm, HP_MAX_ASK } from '../../application/board/table/tokenHp';
import {
  asksCover,
  type MenuEntry,
  type MenuStep,
  type TypedCover,
} from '../../application/board/table/tokenMenu';
import type { TokenCover } from '../../domain/board/BoardToken';
import { MAX_LABEL_LENGTH } from '../../domain/board/GridMap';
import { MAX_BAR_NAME } from '../../domain/board/tokenBars';
import { ActsPanel, type ActsRequest } from '../combat/ActsPanel';
import { DisguiseForm } from './DisguiseForm';

type Props = {
  /** The name of the token, for those who cannot see which one the menu is of. */
  label: string;
  /** Where the menu opens, in pixels of the stage. */
  at: { left: number; top: number };
  step: MenuStep;
  entries: readonly MenuEntry[];
  /** What the step asks, for the one that asks before leaving the party. */
  notice: string | null;
  /** What the hit points step, or the step of spending from a bar, asks, or null at any other step. */
  amountForm: AmountForm | null;
  /** What the step of writing a bar asks, or null at any other step. */
  barForm: BarForm | null;
  /** What the step of choosing the colour of the border asks, or null at any other step. */
  borderForm: BorderForm | null;
  /** What the step of setting the conditions asks, or null at any other step. */
  conditionsForm: ConditionsForm | null;
  /** What the step of attacking or of the saving throw asks, or null at any other step. */
  acts: ActsRequest | null;
  onChoose(entry: MenuEntry): void;
  onRename(typed: string): void;
  /** The disguise the token wears, which the form of a disguise starts from. */
  cover: TokenCover | null;
  onDisguise(typed: TypedCover): void;
  onAmount(typed: { amount: string; max: string }): void;
  onBar(typed: TypedBar): void;
  /** The colour chosen, or null to wear the colour of the side. */
  onBorder(color: string | null): void;
  /** The conditions ticked and the level of exhaustion chosen. */
  onConditions(typed: TypedConditions): void;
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
  amountForm,
  barForm,
  borderForm,
  conditionsForm,
  acts,
  onChoose,
  onRename,
  cover,
  onDisguise,
  onAmount,
  onBar,
  onBorder,
  onConditions,
  onBack,
  onDismiss,
}: Props) {
  const root = useRef<HTMLDivElement>(null);
  const [typed, setTyped] = useState(label);
  const [active, setActive] = useState(0);
  const [amount, setAmount] = useState('');
  const [max, setMax] = useState('');
  const [barName, setBarName] = useState('');
  const [barCurrent, setBarCurrent] = useState('');
  const [barMax, setBarMax] = useState('');
  const [barExtra, setBarExtra] = useState('');
  const [barShown, setBarShown] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [ticked, setTicked] = useState<readonly string[]>([]);
  const [level, setLevel] = useState(0);
  const asking =
    amountForm !== null || barForm !== null || borderForm !== null || conditionsForm !== null;
  const picking = acts?.area.picking ?? false;
  const latest = useRef({ onBack, onDismiss, picking });
  latest.current = { onBack, onDismiss, picking };
  const renaming = step === 'rename';
  const covering = asksCover(step);

  const opening = amountForm?.key ?? barForm?.key ?? borderForm?.key ?? conditionsForm?.key ?? null;
  const startTicked =
    conditionsForm?.options
      .filter(({ checked }) => checked)
      .map(({ id }) => id)
      .join() ?? '';
  const startLevel = conditionsForm?.exhaustion ?? 0;
  const startAmount = amountForm?.amount ?? '';
  const startMax = amountForm?.max ?? '';
  const startBarName = barForm?.name ?? '';
  const startBarCurrent = barForm?.current ?? '';
  const startBarMax = barForm?.max ?? '';
  const startBarExtra = barForm?.extra ?? '';
  const startBarShown = barForm?.shown ?? false;
  useLayoutEffect(() => {
    setActive(0);
    setTyped(label);
    setAmount(startAmount);
    setMax(startMax);
    setBarName(startBarName);
    setBarCurrent(startBarCurrent);
    setBarMax(startBarMax);
    setBarExtra(startBarExtra);
    setBarShown(startBarShown);
    setPicked(null);
    setTicked(startTicked === '' ? [] : startTicked.split(','));
    setLevel(startLevel);
    const first = root.current?.querySelector<HTMLInputElement | HTMLButtonElement>(
      renaming || covering || opening !== null ? 'input' : '[role="menuitem"]',
    );
    first?.focus();
    if (first instanceof HTMLInputElement) first.select();
  }, [
    step,
    renaming,
    covering,
    label,
    opening,
    startAmount,
    startMax,
    startBarName,
    startBarCurrent,
    startBarMax,
    startBarExtra,
    startBarShown,
    startTicked,
    startLevel,
  ]);

  useEffect(() => {
    const away = (event: PointerEvent) => {
      if (!latest.current.picking && !root.current?.contains(event.target as Node)) {
        latest.current.onDismiss();
      }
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
      style={{
        left: `${at.left}px`,
        top: `${at.top}px`,
        width: `${MENU_WIDTH}px`,
        display: picking ? 'none' : undefined,
      }}
    >
      {acts ? (
        <ActsPanel {...acts} />
      ) : amountForm ? (
        <form
          aria-label={amountForm.title}
          onKeyDown={onKeyDown}
          onSubmit={(event) => {
            event.preventDefault();
            onAmount({ amount, max });
          }}
        >
          <label>
            {amountForm.ask}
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
          {amountForm.withMax ? (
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
          {amountForm.error ? (
            <p class="token-menu-notice form-error" role="alert">
              {amountForm.error}
            </p>
          ) : null}
          <button type="submit" class="button">
            Aplicar
          </button>
          <button type="button" class="button button-quiet" onClick={onBack}>
            Cancelar
          </button>
        </form>
      ) : barForm ? (
        <form
          class="token-menu-bar"
          aria-label={barForm.title}
          onKeyDown={onKeyDown}
          onSubmit={(event) => {
            event.preventDefault();
            onBar({
              name: barName,
              current: barCurrent,
              max: barMax,
              extra: barExtra,
              shown: barShown,
            });
          }}
        >
          <label>
            Nombre de la {barForm.ask.toLowerCase()}
            <input
              type="text"
              autocomplete="off"
              class="control"
              value={barName}
              maxLength={MAX_BAR_NAME}
              onInput={(event) => setBarName(event.currentTarget.value)}
            />
          </label>
          <label>
            Valor actual (si lo dejas vacío, el máximo)
            <input
              type="text"
              inputMode="numeric"
              autocomplete="off"
              class="control"
              value={barCurrent}
              maxLength={4}
              onInput={(event) => setBarCurrent(event.currentTarget.value)}
            />
          </label>
          <label>
            Máximo
            <input
              type="text"
              inputMode="numeric"
              autocomplete="off"
              class="control"
              value={barMax}
              maxLength={4}
              onInput={(event) => setBarMax(event.currentTarget.value)}
            />
          </label>
          <label>
            Extra por encima del máximo
            <input
              type="text"
              inputMode="numeric"
              autocomplete="off"
              class="control"
              value={barExtra}
              maxLength={4}
              onInput={(event) => setBarExtra(event.currentTarget.value)}
            />
          </label>
          <label class="token-menu-check">
            <input
              type="checkbox"
              checked={barShown}
              onChange={(event) => setBarShown(event.currentTarget.checked)}
            />{' '}
            La ven todos
          </label>
          {barForm.error ? (
            <p class="token-menu-notice form-error" role="alert">
              {barForm.error}
            </p>
          ) : null}
          <button type="submit" class="button">
            Guardar
          </button>
          <button type="button" class="button button-quiet" onClick={onBack}>
            Cancelar
          </button>
        </form>
      ) : conditionsForm ? (
        <form
          class="token-menu-conditions"
          aria-label={conditionsForm.title}
          onKeyDown={onKeyDown}
          onSubmit={(event) => {
            event.preventDefault();
            onConditions({ ids: ticked, exhaustion: level });
          }}
        >
          <fieldset class="token-menu-conditions-list">
            <legend>Condiciones</legend>
            {conditionsForm.options.map(({ id, name }) => (
              <label key={id} class="token-menu-check">
                <input
                  type="checkbox"
                  checked={ticked.includes(id)}
                  onChange={(event) =>
                    setTicked(
                      event.currentTarget.checked
                        ? [...ticked, id]
                        : ticked.filter((other) => other !== id),
                    )
                  }
                />{' '}
                {name}
              </label>
            ))}
          </fieldset>
          <label>
            Cansancio
            <select
              class="control"
              value={level}
              onChange={(event) => setLevel(Number(event.currentTarget.value))}
            >
              {conditionsForm.levels.map(({ value, name }) => (
                <option key={value} value={value}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" class="button">
            Guardar
          </button>
          <button type="button" class="button button-quiet" onClick={onBack}>
            Cancelar
          </button>
        </form>
      ) : borderForm ? (
        <form
          class="token-menu-border"
          aria-label={borderForm.title}
          onKeyDown={onKeyDown}
          onSubmit={(event) => {
            event.preventDefault();
            if (picked !== null) onBorder(picked);
          }}
        >
          <label>
            {borderForm.ask}
            <input
              type="color"
              class="token-menu-color"
              value={picked ?? borderForm.current ?? NEUTRAL_BORDER}
              onInput={(event) => setPicked(event.currentTarget.value)}
            />
          </label>
          <p class="token-menu-notice">
            El bando se sigue viendo en la marca de la esquina de la ficha.
          </p>
          <button type="submit" class="button" disabled={picked === null}>
            Guardar
          </button>
          {borderForm.current === null ? null : (
            <button type="button" class="button button-quiet" onClick={() => onBorder(null)}>
              Usar el color del bando
            </button>
          )}
          <button type="button" class="button button-quiet" onClick={onBack}>
            Cancelar
          </button>
        </form>
      ) : covering ? (
        <DisguiseForm label={label} cover={cover} onDisguise={onDisguise} onBack={onBack} />
      ) : renaming ? (
        <form
          aria-label={`Renombrar la ficha de ${label}`}
          onKeyDown={onKeyDown}
          onSubmit={(event) => {
            event.preventDefault();
            onRename(typed);
          }}
        >
          <label>
            Nombre nuevo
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
