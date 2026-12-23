import { useEffect, useMemo, useState } from 'preact/hooks';
import {
  createDraftStore,
  type MapDraftRecord,
  overwriteMap,
  type SaveOutcome,
  saveMap,
} from '../../../application/board/editor/draftStore';
import type { EditorStart } from '../../../application/board/editor/loadEditor';
import { browserStorage } from '../../../application/shared/storage';
import type { GridMap } from '../../../domain/board/GridMap';
import { useServices } from '../../services/ServicesProvider';

type Options = {
  id: string;
  start: EditorStart;
  userId: string;
  present: GridMap;
  onSaved(): void;
  /** Goes back to the map that is stored. */
  onDiscard(): void;
};

/** Keeps the draft of the map in this browser and saves it to the library. */
export function useMapSave({ id, start, userId, present, onSaved, onDiscard }: Options) {
  const { maps } = useServices();
  const { name } = start;
  const drafts = useMemo(() => createDraftStore(browserStorage(), userId), [userId]);
  const [saved, setSaved] = useState<GridMap | null>(start.saved);
  const [baseUpdatedAt, setBase] = useState(start.baseUpdatedAt);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const [orphaned, setOrphaned] = useState(false);
  const [draftKept, setDraftKept] = useState(true);
  const dirty = present !== saved;
  const draft: MapDraftRecord = { name, map: present, baseUpdatedAt };

  useEffect(() => {
    if (present === saved) {
      drafts.clear(id);
      setDraftKept(true);
    } else {
      setDraftKept(drafts.save(id, { name, map: present, baseUpdatedAt }));
    }
  }, [present, saved, baseUpdatedAt, drafts, id, name]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const finish = (outcome: SaveOutcome) => {
    if (outcome.ok) {
      setBase(outcome.updatedAt);
      setSaved(present);
      onSaved();
    } else if (outcome.error === 'conflict') {
      setConflict(true);
    } else if (outcome.error === 'not_found') {
      setOrphaned(true);
    } else {
      setProblem(outcome.message);
    }
  };

  const keepStored = () => {
    drafts.clear(id);
    onDiscard();
  };

  return {
    drafts,
    draft,
    dirty,
    draftKept,
    saving,
    /** The map is in the library, so there is a version to go back to. */
    stored: saved !== null,
    problem,
    conflict,
    orphaned,
    keepStored,
    async save() {
      if (!dirty || saving) return;
      setProblem(null);
      setConflict(false);
      setSaving(true);
      const outcome = await saveMap(maps, id, draft);
      setSaving(false);
      finish(outcome);
    },
    async overwrite() {
      setConflict(false);
      setSaving(true);
      const outcome = await overwriteMap(maps, id, draft);
      setSaving(false);
      if (outcome.ok) keepStored();
      else finish(outcome);
    },
  };
}
