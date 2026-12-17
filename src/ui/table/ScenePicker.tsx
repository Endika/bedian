import { useEffect, useRef, useState } from 'preact/hooks';
import type { BarPlace, PickerScene } from '../../application/campaign/play/sceneBar';
import { withBase } from '../../application/navigation/paths';
import { MapThumbnail } from '../campaign/dossier/MapThumbnail';

const NO_MAP_LABEL = 'Sin mapa';

type Props = {
  campaignId: string;
  scenes: readonly PickerScene[];
  /** Something is under way: no button works until it ends. */
  busy: boolean;
  onGo(scene: PickerScene, place: BarPlace): void;
  onClose(): void;
};

/** The picture of a map, asked for only once it is on screen: each one downloads the whole map. */
function LazyThumbnail({ mapId, name }: { mapId: string; name: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    const element = box.current;
    if (seen || !element) return;
    const watcher = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) setSeen(true);
    });
    watcher.observe(element);
    return () => watcher.disconnect();
  }, [seen]);
  return (
    <div ref={box} class="scene-picker-thumb">
      {seen ? <MapThumbnail mapId={mapId} name={name} /> : null}
    </div>
  );
}

/** Every scene of the dossier as a compact card, for the game master to see where to take the group. */
export function ScenePicker({ campaignId, scenes, busy, onGo, onClose }: Props) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);
  return (
    <section
      class="scene-picker"
      role="dialog"
      aria-labelledby="scene-picker-title"
      onKeyDown={(event) => {
        if (event.key === 'Escape') onClose();
      }}
    >
      <header class="scene-picker-head">
        <h2 id="scene-picker-title" tabIndex={-1} ref={heading}>
          Escenas de la campaña
        </h2>
        <button type="button" class="button button-quiet" onClick={onClose}>
          Cerrar
        </button>
      </header>
      <ol class="scene-picker-list">
        {scenes.map((scene) => (
          <li
            key={scene.id}
            class="scene-picker-card"
            data-current={scene.current ? 'true' : undefined}
          >
            <h3>
              <span class="scene-picker-number">Escena {scene.number}</span> {scene.title}
            </h3>
            {scene.current ? <p class="scene-picker-here">El grupo está aquí</p> : null}
            {scene.summary ? <p class="scene-picker-summary">{scene.summary}</p> : null}
            {scene.places.length === 0 ? (
              <p class="form-note">
                {NO_MAP_LABEL}.{' '}
                <a href={withBase(`/campanas/${campaignId}/dosier`)}>Dale un lugar en el dosier</a>
              </p>
            ) : null}
            <ul class="scene-picker-places">
              {scene.places.map((place) => (
                <li key={place.id}>
                  {place.mapId === null ? (
                    <>
                      <span class="scene-picker-place">{place.name}</span>
                      <p class="form-note">
                        {NO_MAP_LABEL}.{' '}
                        <a href={withBase(`/campanas/${campaignId}/dosier`)}>
                          Dale uno en el dosier
                        </a>
                      </p>
                    </>
                  ) : (
                    <>
                      <LazyThumbnail mapId={place.mapId} name={place.name} />
                      <button
                        type="button"
                        class="button"
                        disabled={busy}
                        onClick={() => onGo(scene, place)}
                      >
                        Llevar al grupo aquí{' '}
                        <span class="visually-hidden">
                          a {place.name}, escena {scene.number}
                        </span>
                      </button>
                      <span class="scene-picker-place">{place.name}</span>
                    </>
                  )}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </section>
  );
}
