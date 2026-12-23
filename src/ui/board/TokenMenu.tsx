import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { MENU_WIDTH } from '../../application/board/table/menuPosition';
import { asksCover } from '../../application/board/table/tokenMenu';
import { ActsPanel } from '../combat/acts/ActsPanel';
import { DisguiseForm } from './DisguiseForm';
import { MenuEntries } from './MenuEntries';
import { AmountFields, BarFields, BorderFields, ConditionsFields, NameFields } from './TokenForms';
import type { OpenMenu } from './useTokenMenu';

type Props = {
  menu: OpenMenu;
  /** Where the menu opens, in pixels of the stage. */
  at: { left: number; top: number };
  /** Escape: back to the first step, or out of the menu from there. */
  onBack(): void;
  /** Tab from the entries, or a press elsewhere: out of the menu. */
  onDismiss(): void;
};

/** What the step starts from. A form begins again when it changes, but not when it only says what is wrong. */
const startOf = ({ token, step, ...menu }: OpenMenu): string =>
  JSON.stringify([
    token.label,
    step,
    { ...(menu.amountForm ?? menu.barForm ?? menu.borderForm ?? menu.conditionsForm), error: null },
  ]);

/** What the step offers or asks. */
function Step({ menu, start, onBack, onDismiss }: Omit<Props, 'at'> & { start: string }) {
  const { acts, amountForm, barForm, conditionsForm, borderForm, step, token } = menu;
  if (acts) return <ActsPanel {...acts} />;
  if (amountForm) {
    return <AmountFields key={start} form={amountForm} onSend={menu.amount} onBack={onBack} />;
  }
  if (barForm) return <BarFields key={start} form={barForm} onSend={menu.bar} onBack={onBack} />;
  if (conditionsForm) {
    return (
      <ConditionsFields
        key={start}
        form={conditionsForm}
        onSend={menu.conditions}
        onBack={onBack}
      />
    );
  }
  if (borderForm) {
    return <BorderFields key={start} form={borderForm} onSend={menu.border} onBack={onBack} />;
  }
  if (asksCover(step)) {
    return (
      <DisguiseForm
        label={token.label}
        cover={token.cover}
        onDisguise={menu.disguise}
        onBack={onBack}
      />
    );
  }
  if (step === 'rename') {
    return <NameFields key={start} form={token.label} onSend={menu.rename} onBack={onBack} />;
  }
  return (
    <MenuEntries
      key={start}
      label={token.label}
      entries={menu.entries}
      notice={menu.notice}
      onChoose={menu.choose}
      onLeave={onDismiss}
    />
  );
}

/**
 * The menu of a token, opened where the game master pointed or beside the token. It holds the focus
 * while it is open and moves it with the arrows, one entry at a time as a menu does: Tab leaves it and
 * gives the focus back to the map, as Escape does. A form is asked in the same place, not in a window, and there Tab
 * goes from one field to the next as in any other.
 */
export function TokenMenu({ menu, at, onBack, onDismiss }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const picking = menu.acts?.area.picking ?? false;
  const latest = useRef({ onBack, onDismiss, picking });
  latest.current = { onBack, onDismiss, picking };
  const start = startOf(menu);

  const acting = menu.acts !== null;

  // Attacking and saving throws ask for the focus themselves.
  useLayoutEffect(() => {
    if (acting) return;
    const first = root.current?.querySelector<HTMLElement>('input, [role="menuitem"]');
    first?.focus();
    if (first instanceof HTMLInputElement) first.select();
  }, [start, acting]);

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
      <Step menu={menu} start={start} onBack={onBack} onDismiss={onDismiss} />
    </div>
  );
}
