import { useRef, useState } from 'preact/hooks';
import {
  adjustHitPoints,
  withCurrentHitPoints,
} from '../../../../application/character/sheet/edits';
import { type HomebrewCard, homebrewCards } from '../../../../application/character/sheet/homebrew';
import {
  withHomebrewEquipped,
  withHomebrewRecovered,
  withHomebrewRestored,
  withHomebrewUseSpent,
  withNewHomebrew,
  withoutHomebrew,
} from '../../../../application/character/sheet/homebrewEdits';
import { counted } from '../../../../application/shared/plural';
import type { Character } from '../../../../domain/character/Character';
import type { HomebrewItem } from '../../../../domain/character/Homebrew';
import { rollHealing } from '../../../../domain/mechanics/homebrewHealing';
import { seededRng } from '../../../../domain/shared/seededRng';
import { useProfile } from '../../../auth/ProfileProvider';
import { useServices } from '../../../services/ServicesProvider';
import type { BlockProps } from './blocks';
import { HomebrewForm } from './HomebrewForm';
import { HomebrewImage } from './HomebrewImage';

const ALREADY_WELL = 'Ya tienes todos tus puntos de golpe: no se ha gastado nada.';
const GIFTS_FAILED = 'No he podido comprobar si te han dado algo.';
const REFUSAL_FAILED = 'No se ha podido rechazar. Comprueba tu conexión e inténtalo de nuevo.';

/** The item as it was before the last thing done, and the hit points it gave back. */
type Undo = { item: HomebrewItem; index: number; healed: number };
type Edit = (character: Character, id: string) => Character;

/** The items made up for the character, each with what it does and its story. */
export function HomebrewItems({
  model,
  profile,
  character,
  change,
  origin,
  gifts,
}: Omit<BlockProps, 'casting' | 'dirty'>) {
  const [message, setMessage] = useState('');
  const [undo, setUndo] = useState<Undo | null>(null);
  const { random } = useServices();
  const maximum = model.combat.maxHitPoints;
  const status = useRef<HTMLDivElement>(null);
  const act = (card: HomebrewCard, edit: Edit, done: string, healed = 0) => {
    const items = character.homebrew as readonly HomebrewItem[];
    const index = items.findIndex(({ id }) => id === card.id);
    setUndo({ item: items[index] as HomebrewItem, index, healed });
    setMessage(done);
    change((found) => edit(found, card.id));
    status.current?.focus();
  };
  const heal = (card: HomebrewCard) => {
    const { current } = character.hitPoints;
    if (current >= maximum) {
      setMessage(ALREADY_WELL);
      setUndo(null);
      status.current?.focus();
      return;
    }
    const item = character.homebrew?.find(({ id }) => id === card.id) as HomebrewItem;
    const healed = Math.min(maximum - current, rollHealing(item, seededRng(random.seed())));
    act(
      card,
      (found, id) => adjustHitPoints(withHomebrewUseSpent(found, id), maximum, healed),
      `${card.name} te cura ${counted(healed, 'punto', 'puntos')} de golpe.`,
      healed,
    );
  };
  const [making, setMaking] = useState(false);
  const { displayName } = useProfile();
  return (
    <>
      <h3 class={model.homebrew.length === 0 ? 'no-print' : undefined}>Creaciones</h3>
      {gifts.failed ? <p class="no-print">{GIFTS_FAILED}</p> : null}
      {gifts.waiting.length === 0 ? null : (
        <ul class="sheet-homebrew no-print" aria-label="Te entregan">
          {gifts.waiting.map((gift) => {
            const { item } = gift;
            const [card] = homebrewCards({ homebrew: [item] }, profile) as [HomebrewCard];
            return (
              <li key={gift.id}>
                <HomebrewImage {...card} />
                <div>
                  <h4>
                    {item.madeBy} te entrega: {item.name}
                  </h4>
                  <p class="sheet-homebrew-meta">{card.casting ?? card.baseName}</p>
                  <ul class="sheet-homebrew-effects">
                    {card.effects.map((effect) => (
                      <li key={effect}>{effect}</li>
                    ))}
                  </ul>
                  {item.cost === '' ? null : <p>A cambio: {item.cost}</p>}
                  {card.uses === null ? null : <p class="sheet-homebrew-meta">{card.uses}</p>}
                  <div class="sheet-item-actions">
                    <button
                      type="button"
                      class="button"
                      aria-label={`Coger ${item.name}`}
                      onClick={() => {
                        change((found) => withNewHomebrew(found, item));
                        setMessage(`Has cogido ${item.name}. Guarda la ficha para quedártelo.`);
                        setUndo(null);
                        status.current?.focus();
                      }}
                    >
                      Coger
                    </button>
                    <button
                      type="button"
                      class="button button-quiet"
                      aria-label={`No coger ${item.name}`}
                      onClick={async () => {
                        const gone = await gifts.refuse(gift);
                        setMessage(gone ? `No has cogido ${item.name}.` : REFUSAL_FAILED);
                        setUndo(null);
                        status.current?.focus();
                      }}
                    >
                      No lo quiero
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <ul class="sheet-homebrew">
        {model.homebrew.map((card) => (
          <li key={card.id}>
            <HomebrewImage {...card} />
            <div>
              <h4>{card.name}</h4>
              {card.offRules ? <p class="sheet-homebrew-off">Fuera de reglas</p> : null}
              {card.standing === null ? null : (
                <p>
                  <strong>{card.standing}</strong>
                </p>
              )}
              <p class="sheet-homebrew-meta">{card.casting ?? card.baseName}</p>
              <ul class="sheet-homebrew-effects">
                {card.effects.map((effect) => (
                  <li key={effect}>{effect}</li>
                ))}
              </ul>
              {card.cost === '' ? null : <p>A cambio: {card.cost}</p>}
              {card.uses === null ? null : <p class="sheet-homebrew-meta">{card.uses}</p>}
              {card.wearable ? (
                <>
                  <label class="sheet-check no-print">
                    <input
                      type="checkbox"
                      checked={card.equipped}
                      aria-label={`Equipado: ${card.name}`}
                      onChange={(event) =>
                        change((found) =>
                          withHomebrewEquipped(
                            found,
                            profile,
                            card.id,
                            event.currentTarget.checked,
                          ),
                        )
                      }
                    />
                    <span aria-hidden="true">Equipado</span>
                  </label>
                  {card.equipped ? <span class="print-only">Equipado</span> : null}
                </>
              ) : null}
              <details>
                <summary aria-label={`Historia de ${card.name}`}>Historia</summary>
                <dl class="sheet-homebrew-story">
                  {card.story.map(({ label, text }) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>{text}</dd>
                    </div>
                  ))}
                </dl>
              </details>
              <div class="sheet-item-actions no-print">
                {card.canHeal ? (
                  <button
                    type="button"
                    class="button"
                    aria-label={`Curarme con ${card.name}`}
                    onClick={() => heal(card)}
                  >
                    Curarme
                  </button>
                ) : null}
                {card.canSpend ? (
                  <button
                    type="button"
                    class="button button-quiet"
                    aria-label={`Gastar un uso de ${card.name}`}
                    onClick={() =>
                      act(card, withHomebrewUseSpent, `Has gastado un uso de ${card.name}.`)
                    }
                  >
                    Gastar un uso
                  </button>
                ) : null}
                {card.canRecover ? (
                  <button
                    type="button"
                    class="button button-quiet"
                    aria-label={`Recargar ${card.name}`}
                    onClick={() => act(card, withHomebrewRecovered, `Has recargado ${card.name}.`)}
                  >
                    Recargar
                  </button>
                ) : null}
                <button
                  type="button"
                  class="button button-quiet"
                  aria-label={`Soltar ${card.name}`}
                  onClick={() => act(card, withoutHomebrew, `Has soltado ${card.name}.`)}
                >
                  Soltar
                </button>
              </div>
            </div>
          </li>
        ))}
      </ul>
      {making ? (
        <HomebrewForm
          profile={profile}
          level={model.identity.level}
          madeBy={displayName ?? ''}
          origin={origin}
          onCancel={() => {
            setMaking(false);
            setMessage('No se ha creado nada.');
            setUndo(null);
            status.current?.focus();
          }}
          onMake={(item) => {
            change((found) => withNewHomebrew(found, item));
            setMessage(`Has creado ${item.name}.`);
            setUndo(null);
            setMaking(false);
            status.current?.focus();
          }}
        />
      ) : (
        <button type="button" class="button button-quiet no-print" onClick={() => setMaking(true)}>
          Crear algo nuevo
        </button>
      )}
      <div class="sheet-dropped no-print" role="status" tabIndex={-1} ref={status}>
        {message}
        {undo === null ? null : (
          <button
            type="button"
            class="button button-quiet"
            onClick={() => {
              change((found) =>
                withCurrentHitPoints(
                  withHomebrewRestored(found, undo.item, undo.index),
                  maximum,
                  found.hitPoints.current - undo.healed,
                ),
              );
              setMessage(`${undo.item.name} vuelve a estar como antes.`);
              setUndo(null);
            }}
          >
            Deshacer
          </button>
        )}
      </div>
    </>
  );
}
