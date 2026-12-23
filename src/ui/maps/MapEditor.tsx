import { useEffect, useMemo, useState } from 'preact/hooks';
import { useRoute } from 'preact-iso';
import { createDraftStore, type MapDraftRecord } from '../../application/board/editor/draftStore';
import { type EditorStart, loadEditor } from '../../application/board/editor/loadEditor';
import { isMapId } from '../../application/board/mapCodec';
import { browserStorage } from '../../application/shared/storage';
import { PageHeader } from '../layout/PageHeader';
import { NotFound } from '../pages/NotFound';
import { useServices } from '../services/ServicesProvider';
import { Workbench } from './editor/Workbench';
import { MapsGate } from './MapsGate';
import { OrphanBar } from './OrphanBar';
import './maps.css';

type Load =
  | { status: 'loading' }
  | { status: 'failed'; message: string; orphan: MapDraftRecord | null }
  | { status: 'ready'; start: EditorStart };

function Editor({ id, userId }: { id: string; userId: string }) {
  const { maps } = useServices();
  const drafts = useMemo(() => createDraftStore(browserStorage(), userId), [userId]);
  const [attempt, setAttempt] = useState(0);
  const [load, setLoad] = useState<Load>({ status: 'loading' });

  useEffect(() => {
    let current = true;
    setLoad({ status: 'loading' });
    loadEditor(maps, drafts, id).then((result) => {
      if (!current) return;
      setLoad(
        result.ok
          ? { status: 'ready', start: result.start }
          : { status: 'failed', message: result.message, orphan: result.orphan },
      );
    });
    return () => {
      current = false;
    };
  }, [maps, drafts, id, attempt]);

  if (load.status === 'loading') return <PageHeader title="Editor de mapas" />;
  if (load.status === 'failed') {
    return (
      <div class="page-narrow">
        <PageHeader title="Editor de mapas" />
        <p class="panel" role="alert">
          {load.message}
        </p>
        {load.orphan ? (
          <OrphanBar id={id} drafts={drafts} draft={load.orphan} />
        ) : (
          <button type="button" class="tool" onClick={() => setAttempt(attempt + 1)}>
            Reintentar
          </button>
        )}
      </div>
    );
  }
  return (
    <Workbench
      key={`${id}:${attempt}`}
      id={id}
      userId={userId}
      start={load.start}
      onDiscard={() => setAttempt(attempt + 1)}
    />
  );
}

export function MapEditor() {
  const { id } = useRoute().params as { id: string };
  if (!isMapId(id)) return <NotFound />;
  return (
    <MapsGate title="Editor de mapas">{(userId) => <Editor id={id} userId={userId} />}</MapsGate>
  );
}
