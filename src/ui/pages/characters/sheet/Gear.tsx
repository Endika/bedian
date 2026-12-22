import { useMemo, useRef, useState } from 'preact/hooks';
import { addableItems } from '../../../../application/character/sheet/addItem';
import {
  MAX_COINS,
  MAX_STACK,
  withCoins,
  withEquipped,
  withItem,
  withoutItem,
  withQuantity,
  withRestoredItem,
} from '../../../../application/character/sheet/edits';
import { openingMessage, openPack } from '../../../../application/character/sheet/openPack';
import type { EquipmentEntry } from '../../../../domain/character/Character';
import { EquipmentImage, Facts } from '../../compendium/parts';
import { SelectField } from '../controls';
import type { BlockProps } from './blocks';
import { HomebrewItems } from './Homebrew';
import { NumberField } from './NumberField';

export function Proficiencies({ model }: BlockProps) {
  return (
    <section class="sheet-block" aria-labelledby="sheet-proficiencies">
      <h2 id="sheet-proficiencies">Competencias</h2>
      <Facts facts={model.proficiencies.map(({ label, values }) => [label, values.join(', ')])} />
    </section>
  );
}

function AddItem({
  profile,
  change,
  say,
}: Pick<BlockProps, 'profile' | 'change'> & {
  readonly say: (message: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [itemId, setItemId] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const { items, total } = useMemo(() => addableItems(profile, search), [profile, search]);
  const chosen = items.find(({ id }) => id === itemId);
  return (
    <fieldset class="sheet-add no-print">
      <legend>Añadir al equipo</legend>
      <div class="wz-field">
        <label for="add-search">Buscar un objeto</label>
        <input
          id="add-search"
          type="search"
          autocomplete="off"
          value={search}
          onInput={(event) => setSearch(event.currentTarget.value)}
        />
      </div>
      <p class="wz-hint" role="status">
        {total === 0
          ? 'Nada con ese nombre en el catálogo.'
          : `Mostrando ${items.length} de ${total}.`}
      </p>
      <SelectField
        id="add-item"
        label="Objeto"
        value={chosen === undefined ? null : chosen.id}
        empty="Elige un objeto"
        options={items.map(({ id, label }) => ({ id, label }))}
        onChange={setItemId}
      />
      <NumberField
        id="add-quantity"
        label="Cantidad que añades"
        value={quantity}
        min={1}
        max={MAX_STACK}
        onCommit={setQuantity}
      />
      <button
        type="button"
        class="button button-quiet"
        disabled={chosen === undefined}
        onClick={() => {
          const item = chosen as { id: string; label: string };
          change((found) => withItem(found, item.id, quantity));
          say(`Has añadido ${quantity} × ${item.label} al equipo.`);
          setItemId(null);
        }}
      >
        Añadir al equipo
      </button>
    </fieldset>
  );
}

export function Equipment({ model, profile, character, change }: BlockProps) {
  const [message, setMessage] = useState('');
  const [dropped, setDropped] = useState<{
    readonly entry: EquipmentEntry;
    readonly index: number;
    readonly name: string;
  } | null>(null);
  const drop = (itemId: string, name: string) => {
    const index = character.equipment.findIndex((entry) => entry.itemId === itemId);
    setDropped({ entry: character.equipment[index] as EquipmentEntry, index, name });
    setMessage(`Has soltado ${name}.`);
    change((found) => withoutItem(found, itemId));
  };
  const status = useRef<HTMLDivElement>(null);
  const open = (itemId: string) => {
    const opening = openPack(character, profile, itemId);
    setMessage(openingMessage(opening));
    setDropped(null);
    if (!opening.opened) return;
    const gone = character.equipment.some(
      (entry) => entry.itemId === itemId && entry.quantity === 1,
    );
    change(() => opening.character);
    if (gone) status.current?.focus();
  };
  return (
    <section class="sheet-block" aria-labelledby="sheet-equipment">
      <h2 id="sheet-equipment">Equipo</h2>
      <ul class="sheet-items">
        {model.equipment.map((item) => (
          <li key={item.itemId}>
            <span class="sheet-item-name">
              <EquipmentImage itemId={item.itemId} />
              <span>{item.name}</span>
            </span>
            <span class="print-only">×{item.quantity}</span>
            <span class="no-print">
              <NumberField
                id={`item-${item.itemId}`}
                label={`Cantidad de ${item.name}`}
                value={item.quantity}
                min={1}
                max={MAX_STACK}
                onCommit={(value) => change((found) => withQuantity(found, item.itemId, value))}
              />
            </span>
            {item.wearable ? (
              <>
                <label class="sheet-check no-print">
                  <input
                    type="checkbox"
                    checked={item.equipped}
                    aria-label={`Equipado: ${item.name}`}
                    onChange={(event) =>
                      change((found) =>
                        withEquipped(found, profile, item.itemId, event.currentTarget.checked),
                      )
                    }
                  />
                  <span aria-hidden="true">Equipado</span>
                </label>
                {item.equipped ? <span class="print-only">Equipado</span> : null}
              </>
            ) : null}
            <span
              class={`sheet-item-actions no-print${item.openable ? ' sheet-item-actions-wide' : ''}`}
            >
              {item.openable ? (
                <button
                  type="button"
                  class="button button-quiet"
                  aria-label={`Abrir ${item.name}`}
                  onClick={() => open(item.itemId)}
                >
                  Abrir
                </button>
              ) : null}
              <button
                type="button"
                class="button button-quiet"
                aria-label={`Soltar ${item.name}`}
                onClick={() => drop(item.itemId, item.name)}
              >
                Soltar
              </button>
            </span>
          </li>
        ))}
      </ul>
      <div class="sheet-dropped no-print" role="status" tabIndex={-1} ref={status}>
        {message}
        {dropped === null ? null : (
          <button
            type="button"
            class="button button-quiet"
            onClick={() => {
              change((found) => withRestoredItem(found, dropped.entry, dropped.index));
              setMessage(`Has recuperado ${dropped.name}.`);
              setDropped(null);
            }}
          >
            Deshacer
          </button>
        )}
      </div>
      <AddItem profile={profile} change={change} say={setMessage} />
      <HomebrewItems model={model} profile={profile} character={character} change={change} />
      <h3>Monedas</h3>
      <ul class="sheet-coins">
        {model.coins.map((coin) => (
          <li key={coin.currencyId}>
            <span class="no-print">
              <NumberField
                id={`coin-${coin.currencyId}`}
                label={`${coin.name} (${coin.abbreviation})`}
                value={coin.amount}
                min={0}
                max={MAX_COINS}
                onCommit={(value) => change((found) => withCoins(found, coin.currencyId, value))}
              />
            </span>
            <span class="print-only">
              {coin.name} ({coin.abbreviation}): {coin.amount}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
