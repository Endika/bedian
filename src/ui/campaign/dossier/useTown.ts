import { useEffect, useState } from 'preact/hooks';
import {
  TOWN_NEEDS_NAMES_MESSAGE,
  TOWN_NEEDS_PLACE_MESSAGE,
  TOWN_SAVED_MESSAGE,
  TOWN_WORKING_MESSAGE,
  townErrorMessage,
  townWrittenMessage,
} from '../../../application/ambient/townMessages';
import { placeRequest } from '../../../application/campaign/dossier/placeRequest';
import { townWriterErrorMessage } from '../../../application/campaign/dossier/writerMessages';
import {
  EMPTY_TOWN,
  parseTown,
  type Town,
  type Townsperson,
  townspersonId,
  withoutPerson,
} from '../../../domain/ambient/Town';
import type { DossierPlace } from '../../../domain/campaign/dossier/Dossier';
import { useServices } from '../../services/ServicesProvider';

type Notice = { kind: 'said' | 'failed'; text: string };

const nobody = (): Townsperson => ({
  id: townspersonId(crypto.randomUUID()),
  name: '',
  role: '',
  portrait: null,
  profile: '',
  moves: 'stroll',
  lines: [],
});

/**
 * The people of a place while the game master writes them. They are kept apart from the dossier, with a button of their
 * own; what the AI writes is kept at once, for it was paid for, even if nobody is looking when it arrives.
 */
export function useTown(campaignId: string, place: DossierPlace, cast: readonly string[]) {
  const { towns, writer } = useServices();
  const [town, setTown] = useState<Town | null>(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);

  useEffect(() => {
    let current = true;
    towns.load(campaignId, place.id).then((read) => {
      if (!current) return;
      if (read.ok) setTown(read.value ?? EMPTY_TOWN);
      else setNotice({ kind: 'failed', text: townErrorMessage(read.error) });
    });
    return () => {
      current = false;
    };
  }, [towns, campaignId, place.id]);

  const change = (next: Town) => {
    setTown(next);
    setDirty(true);
    setNotice(null);
  };

  const keep = async (tidy: Town, said: string) => {
    setTown(tidy);
    const saved = await towns.save(campaignId, place.id, tidy);
    setBusy(false);
    setDirty(!saved.ok);
    setNotice(
      saved.ok
        ? { kind: 'said', text: said }
        : { kind: 'failed', text: townErrorMessage(saved.error) },
    );
  };

  /** What is written, tidy, or null when somebody has no name, which the screen says. */
  const tidied = (written: Town): Town | null => {
    const tidy = parseTown(written);
    if (tidy === null) setNotice({ kind: 'failed', text: TOWN_NEEDS_NAMES_MESSAGE });
    return tidy;
  };

  return {
    /** Null until it is read. */
    town,
    dirty,
    busy,
    notice,
    add(written: Town): string {
      const someone = nobody();
      change({ ...written, people: [...written.people, someone] });
      return someone.id;
    },
    edit: (written: Town, id: string, fields: Partial<Townsperson>) =>
      change({
        ...written,
        people: written.people.map((person) =>
          person.id === id ? { ...person, ...fields } : person,
        ),
      }),
    remove: (written: Town, id: string) => change(withoutPerson(written, id)),
    removeTalk: (written: Town, index: number) =>
      change({ ...written, talks: written.talks.filter((_, at) => at !== index) }),
    async save(written: Town) {
      const tidy = tidied(written);
      if (tidy === null) return;
      setBusy(true);
      await keep(tidy, TOWN_SAVED_MESSAGE);
    },
    async populate(written: Town, count: number) {
      const tidy = tidied(written);
      if (tidy === null) return;
      const request = placeRequest(place);
      if (request === null) {
        setNotice({ kind: 'failed', text: TOWN_NEEDS_PLACE_MESSAGE });
        return;
      }
      setBusy(true);
      setNotice({ kind: 'said', text: TOWN_WORKING_MESSAGE });
      const drafted = await writer.draftTown({
        campaignId,
        request,
        count,
        people: tidy.people,
        cast,
      });
      if (drafted.ok) return keep(drafted.value, townWrittenMessage(drafted.value));
      setBusy(false);
      setNotice({ kind: 'failed', text: townWriterErrorMessage(drafted) });
    },
  };
}
