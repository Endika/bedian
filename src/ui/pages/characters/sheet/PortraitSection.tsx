import { useEffect, useRef, useState } from 'preact/hooks';
import { blobSource } from '../../../../application/assets/blobSource';
import { inspectImage } from '../../../../application/assets/compressImage';
import { MAX_ZOOM, type PortraitCrop } from '../../../../application/assets/cropPortrait';
import { compressErrorMessage } from '../../../../application/assets/messages';
import {
  type Picked,
  type PortraitControls,
  previewOf,
  START_CONTROLS,
  ZOOM_STEP,
} from '../../../../application/assets/portraitEditor';
import { savePortrait } from '../../../../application/assets/savePortrait';
import {
  assetUrl,
  STAGE_LABELS,
  type UploadStage,
} from '../../../../application/assets/uploadImage';
import type { CharacterRepository } from '../../../../application/character/CharacterRepository';
import { characterErrorMessage } from '../../../../application/character/messages';
import { useServices } from '../../../services/ServicesProvider';

const ACCEPTED = 'image/jpeg,image/png,image/webp';
const PREVIEW_PX = 160;

export const PORTRAIT_SAVED =
  'Retrato guardado: las fichas de este personaje lo llevarán en la mesa.';
export const PORTRAIT_REMOVED =
  'Retrato quitado: las fichas vuelven a llevar el retrato por defecto.';

type Current =
  | { status: 'loading' }
  | { status: 'none' }
  | { status: 'ready'; url: string }
  | { status: 'failed'; message: string };

type Editing = { url: string; image: HTMLImageElement; picked: Picked };

type Props = {
  repository: CharacterRepository;
  characterId: string;
  name: string;
  /** The stock portrait the character wears while it has none of its own. */
  defaultPortrait: string | null;
  /** Told the picture it wears each time it changes; null for one that only has its initial. */
  onShown: (url: string | null) => void;
};

/**
 * The portrait of a character, which every token of it wears at the table in place of its initial: pick a
 * photo, choose with three sliders what the round window shows of it, and keep it, change it or take it away.
 */
export function PortraitSection({
  repository,
  characterId,
  name,
  defaultPortrait,
  onShown,
}: Props) {
  const { assets, illustrations, uploads } = useServices();
  const picker = useRef<HTMLInputElement>(null);
  const saving = useRef(false);
  const [current, setCurrent] = useState<Current>({ status: 'loading' });
  const [editing, setEditing] = useState<Editing | null>(null);
  const [controls, setControls] = useState(START_CONTROLS);
  const [stage, setStage] = useState<UploadStage | 'saving' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const busy = stage !== null;
  const stock = defaultPortrait === null ? null : illustrations.portrait(defaultPortrait);
  const shown = current.status === 'ready' ? current.url : stock;
  useEffect(() => onShown(shown), [shown]);

  const show = async (assetId: string | null): Promise<Current> => {
    if (assetId === null) return { status: 'none' };
    const found = await assetUrl(assets, assetId);
    return found.ok
      ? { status: 'ready', url: found.url }
      : { status: 'failed', message: found.message };
  };

  useEffect(() => {
    repository.portrait(characterId).then(async (found) => {
      setCurrent(
        found.ok
          ? await show(found.value)
          : { status: 'failed', message: characterErrorMessage(found.error) },
      );
    });
  }, [repository, characterId]);

  const editingUrl = editing?.url;
  useEffect(
    () => () => {
      if (editingUrl) URL.revokeObjectURL(editingUrl);
    },
    [editingUrl],
  );

  const pick = async (event: Event) => {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || busy) return;
    setError(null);
    setNotice('');
    const inspected = await inspectImage(blobSource(file));
    if (!inspected.ok) {
      setError(compressErrorMessage(inspected.error));
      return;
    }
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      setControls(START_CONTROLS);
      setEditing({
        url,
        image,
        picked: { width: image.naturalWidth, height: image.naturalHeight },
      });
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      setError(compressErrorMessage('unreadable'));
    };
    image.src = url;
  };

  const preview = editing && previewOf(editing.picked, controls, PREVIEW_PX);

  const save = async (edited: Editing, crop: PortraitCrop) => {
    if (saving.current) return;
    saving.current = true;
    setError(null);
    const saved = await savePortrait(
      { assets, ...uploads },
      repository,
      characterId,
      edited.image,
      crop,
      setStage,
    );
    if (saved.ok) {
      setStage('saving');
      setCurrent(await show(saved.assetId));
      setEditing(null);
      setNotice(PORTRAIT_SAVED);
    } else setError(saved.message);
    setStage(null);
    saving.current = false;
  };

  const remove = async () => {
    setError(null);
    setStage('saving');
    const done = await repository.setPortrait(characterId, null);
    setStage(null);
    if (done.ok) {
      setCurrent({ status: 'none' });
      setNotice(PORTRAIT_REMOVED);
    } else setError(characterErrorMessage(done.error));
  };

  const change = (changes: Partial<PortraitControls>) =>
    setControls((before) => ({ ...before, ...changes }));

  return (
    <section class="sheet-portrait" aria-label="Retrato">
      <div class="sheet-portrait-face">
        {shown ? (
          <img src={shown} alt={`Retrato de ${name}`} width={96} height={96} />
        ) : (
          <span class="sheet-portrait-none" aria-hidden="true">
            {[...name][0]?.toUpperCase()}
          </span>
        )}
      </div>
      <div class="sheet-portrait-actions">
        <input
          ref={picker}
          class="visually-hidden"
          type="file"
          accept={ACCEPTED}
          tabIndex={-1}
          aria-label="Elegir una foto para el retrato"
          onChange={pick}
        />
        <button
          type="button"
          class="button button-quiet"
          disabled={busy || current.status === 'loading'}
          onClick={() => (picker.current as HTMLInputElement).click()}
        >
          {current.status === 'ready' ? 'Cambiar el retrato' : 'Poner un retrato'}
        </button>
        {current.status === 'ready' ? (
          <button type="button" class="button button-quiet" disabled={busy} onClick={remove}>
            Quitar el retrato
          </button>
        ) : null}
      </div>
      {current.status === 'failed' ? (
        <p class="form-error" role="alert">
          {current.message}
        </p>
      ) : null}
      {editing && preview ? (
        <form
          class="sheet-portrait-editor"
          aria-label="Recortar el retrato"
          onSubmit={(event) => {
            event.preventDefault();
            save(editing, preview.crop);
          }}
        >
          <div
            class="sheet-portrait-preview"
            role="img"
            aria-label="Así se verá el retrato en la ficha"
            style={{
              width: `${PREVIEW_PX}px`,
              height: `${PREVIEW_PX}px`,
              backgroundImage: `url(${editing.url})`,
              backgroundSize: preview.backgroundSize,
              backgroundPosition: preview.backgroundPosition,
            }}
          />
          <label>
            Acercar
            <input
              type="range"
              min={1}
              max={MAX_ZOOM}
              step={ZOOM_STEP}
              value={controls.zoom}
              onInput={(event) => change({ zoom: Number(event.currentTarget.value) })}
            />
          </label>
          <label>
            Mover a los lados
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={controls.x}
              onInput={(event) => change({ x: Number(event.currentTarget.value) })}
            />
          </label>
          <label>
            Mover arriba y abajo
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={controls.y}
              onInput={(event) => change({ y: Number(event.currentTarget.value) })}
            />
          </label>
          <div class="sheet-actions">
            <button type="submit" class="button" disabled={busy}>
              Guardar el retrato
            </button>
            <button
              type="button"
              class="button button-quiet"
              disabled={busy}
              onClick={() => setEditing(null)}
            >
              Cancelar
            </button>
          </div>
        </form>
      ) : null}
      <div role="status">
        {stage === 'saving' ? 'Guardando el retrato…' : stage ? STAGE_LABELS[stage] : notice}
      </div>
      {error ? (
        <p class="form-error" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}
