import { useState } from 'preact/hooks';
import { type ItemSection, placeLinks } from '../../../application/campaign/dossier/dossierEditor';
import { type Desk, newId } from './desk';
import { fieldId, itemName, itemRef, SECTIONS } from './sections';

type PlaceRemoval = {
  id: string;
  index: number;
  name: string;
  encounters: number;
  scenes: number;
};

const specOf = (section: ItemSection) => SECTIONS.find((candidate) => candidate.key === section)!;

const capitalized = (text: string): string => `${text[0]?.toUpperCase()}${text.slice(1)}`;

/** Adds, takes out and moves the items of a section, and says what has been done. */
export function useItemEdits(desk: Desk, openCard: (section: ItemSection, id: string) => void) {
  /** A place that is used somewhere is asked about before it is taken out. */
  const [removing, setRemoving] = useState<PlaceRemoval | null>(null);
  const { draft, busy, change, announce, focusOn } = desk;

  const take = (section: ItemSection, id: string, index: number) => {
    const spec = specOf(section);
    const name = itemName(spec, draft[section][index] as Record<string, unknown>);
    change({ type: 'remove', section, id });
    focusOn(`dossier-add-${section}`);
    announce(`Se ha quitado ${itemRef(spec, index)}${name ? `: ${name}` : ''}.`);
  };

  return {
    removing,
    add(section: ItemSection) {
      if (busy) return;
      const id = newId();
      const { article, noun, fields } = specOf(section);
      change({ type: 'add', section, id });
      openCard(section, id);
      focusOn(fieldId(fields[0]!.name, id));
      announce(`Se ha añadido ${article} ${noun} ${draft[section].length + 1}.`);
    },
    remove(section: ItemSection, id: string, index: number) {
      if (busy) return;
      const links = section === 'places' ? placeLinks(draft, id) : null;
      if (links && links.encounters + links.scenes > 0) {
        setRemoving({ id, index, name: draft.places[index]!.name.trim(), ...links });
        return;
      }
      take(section, id, index);
    },
    move(section: ItemSection, id: string, by: -1 | 1, index: number) {
      if (busy) return;
      const spec = specOf(section);
      const list = draft[section] as readonly Record<string, unknown>[];
      const to = index + by;
      const name = itemName(spec, list[index] as Record<string, unknown>);
      change({ type: 'move', section, id, by });
      const [stays, other, edge] = by === -1 ? ['up', 'down', 0] : ['down', 'up', list.length - 1];
      focusOn(`dossier-${to === edge ? other : stays}-${id}`);
      const who = name || capitalized(`${spec.noun} ${index + 1}`);
      announce(`${who} pasa al puesto ${to + 1} de ${list.length}.`);
    },
    cancelRemoval() {
      focusOn(`dossier-remove-${(removing as PlaceRemoval).id}`);
      setRemoving(null);
    },
    confirmRemoval() {
      const { id, index } = removing as PlaceRemoval;
      setRemoving(null);
      take('places', id, index);
    },
  };
}
