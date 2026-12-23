import { useEffect, useRef, useState } from 'preact/hooks';
import type { Illustrations } from '../../../application/assets/Illustrations';
import { faceKey, type PortraitFace, stockAddress } from '../../../application/assets/portraitFace';
import { signMany } from '../../../application/assets/signMany';
import { listModel } from '../../../application/character/sheet/listModel';
import {
  burned,
  DELETE_BODY,
  DELETE_FAILED,
  DELETE_TITLE,
  LIST_EMPTY,
  LIST_LEAD,
  LIST_LOAD_ERROR,
  LIST_TITLE,
  UNREADABLE,
} from '../../../application/character/sheet/messages';
import { withBase } from '../../../application/navigation/paths';
import { PageHeader } from '../../layout/PageHeader';
import { useServices } from '../../services/ServicesProvider';
import { useLoad } from '../compendium/useLoad';
import { ConfirmDialog } from './ConfirmDialog';
import { RosterFace } from './RosterFace';
import { SignedIn } from './SignedIn';
import './sheet/sheet.css';

const faceUrl = (
  face: PortraitFace,
  signed: Readonly<Record<string, string>>,
  illustrations: Illustrations,
) => {
  const key = faceKey(face);
  return key === null ? undefined : (stockAddress(key, illustrations) ?? signed[key]);
};

type Doomed = { readonly id: string; readonly label: string };

function Listing() {
  const { assets, characters, illustrations, profiles } = useServices();
  const { state, retry } = useLoad(async () => {
    const profile = await profiles.load();
    const listing = await characters.list();
    const wanted = listing.ok
      ? listing.value.characters.flatMap((c) => c.portraitAssetId ?? [])
      : [];
    return { profile, listing, faces: await signMany(assets, wanted) };
  }, [assets, characters, profiles]);
  const [doomed, setDoomed] = useState<Doomed | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [gone, setGone] = useState<readonly string[]>([]);
  const [announcement, setAnnouncement] = useState('');
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (gone.length > 0) (heading.current as HTMLHeadingElement).focus();
  }, [gone.length]);

  if (state.status === 'loading') {
    return (
      <>
        <PageHeader title={LIST_TITLE} lead={LIST_LEAD} />
        <p class="compendium-notice" role="status">
          Revolviendo el archivo…
        </p>
      </>
    );
  }
  if (state.status === 'failed' || !state.data.listing.ok) {
    return (
      <>
        <PageHeader title={LIST_TITLE} />
        <div class="compendium-notice" role="alert">
          <p>{LIST_LOAD_ERROR}</p>
          <button type="button" class="cta" onClick={retry}>
            Reintentar
          </button>
        </div>
      </>
    );
  }
  const { faces } = state.data;
  const listed = listModel(state.data.listing.value, state.data.profile);
  const model = {
    rows: listed.rows.filter(({ id }) => !gone.includes(id)),
    unreadable: listed.unreadable.filter(({ id }) => !gone.includes(id)),
  };

  const remove = async (target: Doomed) => {
    setBusy(true);
    const result = await characters.delete(target.id);
    setBusy(false);
    if (result.ok) {
      setDoomed(null);
      setGone([...gone, target.id]);
      setAnnouncement(burned(target.label));
    } else {
      setError(DELETE_FAILED);
    }
  };

  const ask = (target: Doomed) => {
    setError(null);
    setDoomed(target);
  };

  return (
    <>
      <PageHeader title={LIST_TITLE} lead={LIST_LEAD} focusRef={heading} />
      <p class="roster-status" role="status">
        {announcement}
      </p>
      <p>
        <a class="cta" href={withBase('/personajes/nuevo')}>
          Crear personaje
        </a>
      </p>
      {model.rows.length === 0 && model.unreadable.length === 0 ? (
        <p class="panel" role="status">
          {LIST_EMPTY}
        </p>
      ) : null}
      <ul class="roster">
        {model.rows.map((row) => (
          <li key={row.id} class="roster-item">
            <div class="roster-who">
              <RosterFace name={row.name} url={faceUrl(row, faces, illustrations)} />
              <div>
                <h2>
                  <a href={withBase(`/personajes/${row.id}`)}>{row.name}</a>
                </h2>
                <p>
                  {row.line} · Nivel {row.level}
                </p>
                <p class="roster-date">Actualizado el {row.updated}</p>
              </div>
            </div>
            <button
              type="button"
              class="button button-quiet"
              aria-label={`Borrar a ${row.name}`}
              onClick={() => ask({ id: row.id, label: row.name })}
            >
              Borrar
            </button>
          </li>
        ))}
        {model.unreadable.map((row) => (
          <li key={row.id} class="roster-item roster-unreadable">
            <div>
              <h2>{row.label}</h2>
              <p>{UNREADABLE}</p>
            </div>
            <button
              type="button"
              class="button button-quiet"
              aria-label={`Borrar: ${row.label}`}
              onClick={() => ask(row)}
            >
              Borrar
            </button>
          </li>
        ))}
      </ul>
      {doomed === null ? null : (
        <ConfirmDialog
          id="delete-listed"
          title={DELETE_TITLE}
          body={`${doomed.label}. ${DELETE_BODY}`}
          confirmLabel="Borrar para siempre"
          cancelLabel="Conservarlo"
          busy={busy}
          error={error}
          onConfirm={() => remove(doomed)}
          onCancel={() => setDoomed(null)}
        />
      )}
    </>
  );
}

export function CharacterList() {
  return (
    <SignedIn title={LIST_TITLE} purpose="ver tus personajes">
      {() => <Listing />}
    </SignedIn>
  );
}
