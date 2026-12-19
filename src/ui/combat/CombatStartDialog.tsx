import { useRef, useState } from 'preact/hooks';
import {
  CANCEL,
  GROUP_TITLES,
  NOT_AS_GM,
  SIDE_WORDS,
  START_SUBMIT,
  START_TITLE,
  STARTING,
  SURPRISED,
} from '../../application/combat/combatTexts';
import {
  type Fighter,
  startChoices,
  startRequestOf,
  startsTicked,
} from '../../application/combat/startChoices';
import type { BoardToken } from '../../domain/board/BoardToken';
import { useModal } from '../layout/useModal';
import '../pages/characters/sheet/sheet.css';

type Props = {
  tokens: readonly BoardToken[];
  /** Whether the table is looked at as the game master, the only view with every creature to choose from. */
  whole: boolean;
  /** Starts the combat; says what went wrong, or null when it started. */
  onStart(request: {
    requestKey: string;
    tokenIds: string[];
    surprised: string[];
  }): Promise<string | null>;
  onClose(): void;
  /** A fresh key for each opening; replaced in tests. */
  newKey?: () => string;
};

const toggled = (list: readonly string[], id: string): string[] =>
  list.includes(id) ? list.filter((one) => one !== id) : [...list, id];

/** The dialog that picks who fights, and who is surprised, for the game master to start a combat. */
export function CombatStartDialog({
  tokens,
  whole,
  onStart,
  onClose,
  newKey = () => crypto.randomUUID(),
}: Props) {
  const [choices] = useState(() => startChoices(tokens));
  const [ticked, setTicked] = useState(() => startsTicked(choices));
  const [surprised, setSurprised] = useState<string[]>([]);
  const [requestKey] = useState(newKey);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const { box, onKeyDown } = useModal(heading, onClose);

  const submit = async (event: Event) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    const failed = await onStart({ requestKey, ...startRequestOf(ticked, surprised) });
    setBusy(false);
    if (failed !== null) setError(failed);
  };

  const row = (fighter: Fighter) => {
    const on = ticked.includes(fighter.id);
    return (
      <li key={fighter.id} class="combat-pick">
        <label class="combat-pick-who">
          <input
            type="checkbox"
            checked={on}
            onChange={() => setTicked(toggled(ticked, fighter.id))}
          />
          <span>{fighter.label}</span>{' '}
          <small class="combat-pick-side">{SIDE_WORDS[fighter.side]}</small>
        </label>
        <label class="combat-pick-surprised">
          <input
            type="checkbox"
            disabled={!on}
            checked={on && surprised.includes(fighter.id)}
            onChange={() => setSurprised(toggled(surprised, fighter.id))}
          />
          <span>
            {SURPRISED} <span class="visually-hidden">{fighter.label}</span>
          </span>
        </label>
      </li>
    );
  };

  const group = (title: string, fighters: readonly Fighter[]) =>
    fighters.length === 0 ? null : (
      <fieldset class="combat-group">
        <legend>{title}</legend>
        <ul class="combat-picks">{fighters.map(row)}</ul>
      </fieldset>
    );

  return (
    <div class="dialog-backdrop">
      <div
        ref={box}
        class="dialog combat-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="combat-start-title"
        onKeyDown={onKeyDown}
      >
        <form class="combat-dialog-body" onSubmit={submit}>
          <h2 id="combat-start-title" tabIndex={-1} ref={heading}>
            {START_TITLE}
          </h2>
          {whole ? (
            <div class="combat-dialog-lists">
              {group(GROUP_TITLES.party, choices.party)}
              {group(GROUP_TITLES.inView, choices.inView)}
              {group(GROUP_TITLES.hidden, choices.hidden)}
            </div>
          ) : (
            <p class="form-note">{NOT_AS_GM}</p>
          )}
          {error === null ? null : (
            <p class="form-error" role="alert">
              {error}
            </p>
          )}
          <div class="dialog-actions">
            <button type="button" class="button button-quiet" onClick={onClose}>
              {CANCEL}
            </button>
            {whole ? (
              <button type="submit" class="button" aria-disabled={busy ? 'true' : undefined}>
                {busy ? STARTING : START_SUBMIT}
              </button>
            ) : null}
          </div>
        </form>
      </div>
    </div>
  );
}
