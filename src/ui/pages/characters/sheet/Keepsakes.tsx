import { useRef, useState } from 'preact/hooks';
import {
  MAX_KEEPSAKE_NAME,
  withKeepsake,
  withoutKeepsake,
} from '../../../../application/character/sheet/edits';
import type { BlockProps } from './blocks';

/** What the character carries that is in no book of rules: a key, a letter, a promise in writing. */
export function Keepsakes({ character, change }: Pick<BlockProps, 'character' | 'change'>) {
  const [name, setName] = useState('');
  const [message, setMessage] = useState('');
  const status = useRef<HTMLParagraphElement>(null);
  const { keepsakes = [] } = character;
  const said = name.trim();
  return (
    <>
      <h3 class={keepsakes.length === 0 ? 'no-print' : undefined}>Objetos de la historia</h3>
      <ul class="sheet-items">
        {keepsakes.map((one) => (
          <li key={one.name}>
            <span class="sheet-item-name">
              {one.name}
              {one.quantity > 1 ? ` ×${one.quantity}` : null}
            </span>
            <span class="sheet-item-actions no-print">
              <button
                type="button"
                class="button button-quiet"
                aria-label={`Soltar ${one.name}`}
                onClick={() => {
                  change((found) => withoutKeepsake(found, one.name));
                  setMessage(`Has soltado ${one.name}.`);
                  status.current?.focus();
                }}
              >
                Soltar
              </button>
            </span>
          </li>
        ))}
      </ul>
      <p class="no-print" role="status" tabIndex={-1} ref={status}>
        {message}
      </p>
      <div class="sheet-add no-print">
        <label for="keepsake-name">Algo de la historia que llevas</label>
        <input
          id="keepsake-name"
          type="text"
          autocomplete="off"
          maxLength={MAX_KEEPSAKE_NAME}
          value={name}
          onInput={(event) => setName(event.currentTarget.value)}
        />
        <button
          type="button"
          class="button button-quiet"
          disabled={said === ''}
          onClick={() => {
            change((found) => withKeepsake(found, said, 1));
            setMessage(`Llevas ${said}.`);
            setName('');
          }}
        >
          Añadir a la bolsa
        </button>
      </div>
    </>
  );
}
