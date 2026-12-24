import { useState } from 'preact/hooks';
import { personPiece } from '../../application/board/table/pieces';
import { MAX_LABEL_LENGTH } from '../../domain/board/GridMap';
import { useServices } from '../services/ServicesProvider';
import { Draggable, type PieceHandlers } from './Draggable';
import { PortraitOption } from './PortraitOption';

/** Somebody the group may meet: a face of the gallery, and a name for it. */
export function PeopleSection({ handlers }: { handlers: PieceHandlers }) {
  const { illustrations } = useServices();
  const [portrait, setPortrait] = useState<{ id: string; name: string } | null>(null);
  const [name, setName] = useState('');
  const piece = portrait && personPiece(portrait, name);
  return (
    <section aria-labelledby="pieces-people">
      <h3 id="pieces-people">Gente</h3>
      <fieldset class="disguise-gallery piece-gallery">
        <legend>Elige una cara</legend>
        {illustrations.people.map((option) => (
          <PortraitOption
            key={option.id}
            group="piece-person"
            option={option}
            checked={portrait?.id === option.id}
            onPick={() => setPortrait(option)}
          />
        ))}
      </fieldset>
      {portrait && piece ? (
        <>
          <label>
            Nombre
            <input
              class="control"
              type="text"
              value={name}
              placeholder={portrait.name}
              maxLength={MAX_LABEL_LENGTH}
              onInput={(event) => setName(event.currentTarget.value)}
            />
          </label>
          <Draggable
            piece={piece}
            caption={piece.label}
            face={illustrations.portrait(portrait.id)}
            props={handlers}
          />
        </>
      ) : null}
    </section>
  );
}
