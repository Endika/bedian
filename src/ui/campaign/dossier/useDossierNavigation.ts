import { useEffect, useRef, useState } from 'preact/hooks';
import type { ItemSection } from '../../../application/campaign/dossier/dossierEditor';
import type { DossierPending } from '../../../application/campaign/dossier/dossierStatus';
import {
  hasPending,
  nextPending,
  pendingKey,
} from '../../../application/campaign/dossier/dossierSummaryMessages';
import type { Dossier } from '../../../domain/campaign/dossier/Dossier';
import { focusField } from '../../auth/focusField';
import type { Place } from './DossierIndex';
import type { Card } from './desk';
import { mapBoxId } from './PlaceMap';
import { fieldId, placeEditorCard, sectionId, targetFieldId } from './sections';

type Options = {
  draft: Dossier;
  /** The place editor to open, by its key, for who comes back from its map. */
  returnTo: string | undefined;
  /** What was left unsaved is still asked about, and the place to return to may only be there. */
  asking: boolean;
};

/** Which section and cards of the dossier are open, and where the focus goes. */
export function useDossierNavigation({ draft, returnTo, asking }: Options) {
  const [current, setCurrent] = useState<Place | null>(null);
  const [openCards, setOpenCards] = useState<Partial<Record<ItemSection, string | null>>>({});
  const [focus, setFocus] = useState<{ id: string; atTop?: true } | null>(null);
  const [returning, setReturning] = useState(returnTo);
  const [returned, setReturned] = useState<string | null>(null);
  const lastPending = useRef<{ at: number; key: string } | null>(null);

  useEffect(() => {
    if (!focus) return;
    focusField(focus.id);
    if (focus.atTop) document.getElementById(focus.id)?.scrollIntoView?.({ block: 'start' });
  }, [focus]);

  const openCard = (section: ItemSection, id: string | null) =>
    setOpenCards((now) => ({ ...now, [section]: id }));

  const go = (place: Place, focusId: string, card?: Card) => {
    setCurrent(place);
    if (card) openCard(card.section, card.id);
    setFocus({ id: focusId, atTop: true });
  };

  useEffect(() => {
    if (returning === undefined || asking) return;
    setReturning(undefined);
    const card = placeEditorCard(draft, returning);
    if (!card) return;
    setReturned(card.placeId);
    go(card.section, mapBoxId(returning), card);
  }, [returning, asking, draft]);

  const goToEntry = ({ target }: DossierPending) =>
    go(
      target.section ?? 'general',
      targetFieldId(target),
      target.section && target.itemId ? { section: target.section, id: target.itemId } : undefined,
    );

  return {
    current,
    openCards,
    /** The place whose map the person comes back from. */
    returned,
    openCard,
    focusOn: (id: string) => setFocus({ id }),
    go,
    goToEntry,
    toggle: (section: ItemSection, shown: boolean) =>
      setCurrent((now) => (shown ? section : now === section ? null : now)),
    jump: (place: Place) => go(place, place === 'general' ? fieldId('title') : sectionId(place)),
    /** The way to what is still to be done after what was last gone to, or null when nothing is. */
    toNext: (pending: readonly DossierPending[]) =>
      hasPending(pending)
        ? () => {
            const next = nextPending(pending, lastPending.current);
            lastPending.current = { at: next.at, key: pendingKey(next.entry) };
            goToEntry(next.entry);
          }
        : null,
  };
}
