import { useEffect, useState } from 'preact/hooks';
import { ambientPiece } from '../../application/board/table/pieces';
import { scriptOf } from '../../domain/ambient/placeTown';
import type { Townsperson } from '../../domain/ambient/Town';
import type { BoardToken } from '../../domain/board/BoardToken';
import { useServices } from '../services/ServicesProvider';
import { Draggable, type PieceHandlers } from './Draggable';

type Props = { campaignId: string; tokens: readonly BoardToken[]; handlers: PieceHandlers };

/** The people of the places of the campaign who are not on the board: a board that was made before them has nobody. */
export function TownsfolkSection({ campaignId, tokens, handlers }: Props) {
  const { towns, illustrations } = useServices();
  const [people, setPeople] = useState<readonly Townsperson[]>([]);
  useEffect(() => {
    let current = true;
    towns.everybody(campaignId).then((read) => {
      if (current && read.ok) setPeople(read.value);
    });
    return () => {
      current = false;
    };
  }, [towns, campaignId]);
  const absent = people.filter(({ id }) => tokens.every((token) => token.ambientScript !== id));
  if (absent.length === 0) return null;
  return (
    <section aria-labelledby="pieces-townsfolk">
      <h3 id="pieces-townsfolk">Vecinos</h3>
      {absent.map((person) => (
        <Draggable
          key={person.id}
          piece={{ ...ambientPiece(scriptOf(person)), label: person.name }}
          caption={person.name}
          note={person.role || undefined}
          face={person.portrait === null ? null : illustrations.portrait(person.portrait)}
          props={handlers}
        />
      ))}
    </section>
  );
}
