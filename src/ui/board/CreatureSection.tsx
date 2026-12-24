import { useState } from 'preact/hooks';
import {
  CREATURE_SIDES,
  type CreatureSide,
  creaturePiece,
} from '../../application/board/table/pieces';
import type { MonsterEntry } from '../../application/compendium/listings';
import { MAX_LABEL_LENGTH } from '../../domain/board/GridMap';
import { MonsterSearch } from '../search/MonsterSearch';
import { useServices } from '../services/ServicesProvider';
import { Draggable, type PieceHandlers } from './Draggable';

/** The creatures of the bestiary to put on the board, as foes unless the game master says otherwise. */
export function CreatureSection({ handlers }: { handlers: PieceHandlers }) {
  const { illustrations } = useServices();
  const [opened, setOpened] = useState(false);
  const [monster, setMonster] = useState<MonsterEntry | null>(null);
  const [name, setName] = useState('');
  const [side, setSide] = useState<CreatureSide>('foe');
  const piece = monster && creaturePiece(monster, name, side);
  return (
    <section aria-labelledby="pieces-creatures">
      <h3 id="pieces-creatures">Bestias y enemigos</h3>
      {opened ? (
        <MonsterSearch
          selectedId={monster?.id ?? null}
          onPick={(picked) => {
            setMonster(picked);
            setName('');
          }}
        />
      ) : (
        <button type="button" class="button button-quiet" onClick={() => setOpened(true)}>
          Abrir el bestiario
        </button>
      )}
      {monster && piece ? (
        <>
          <label>
            Nombre
            <input
              class="control"
              type="text"
              value={name}
              placeholder={monster.name}
              maxLength={MAX_LABEL_LENGTH}
              onInput={(event) => setName(event.currentTarget.value)}
            />
          </label>
          <label>
            Bando
            <select
              class="control"
              value={side}
              onChange={(event) => setSide(event.currentTarget.value as CreatureSide)}
            >
              {CREATURE_SIDES.map((option) => (
                <option key={option.side} value={option.side}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <Draggable
            piece={piece}
            caption={piece.label}
            face={illustrations.creature(monster.id)}
            props={handlers}
          />
        </>
      ) : null}
    </section>
  );
}
