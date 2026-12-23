import { useEffect, useRef } from 'preact/hooks';
import { minimapFrame } from '../../application/board/editor/minimap';
import type { Size } from '../../application/board/editor/viewport';
import { useLoad } from '../pages/compendium/useLoad';
import { useServices } from '../services/ServicesProvider';
import type { DrawContext } from './drawContext';
import { drawMinimap } from './drawMinimap';
import { readPalette } from './palette';
import { useNearViewport } from './useNearViewport';
import { useThemeVersion } from './useThemeVersion';
import './thumbnail.css';

/** The box a map is fitted into, in CSS pixels. */
export const THUMBNAIL_BOX: Size = { width: 160, height: 112 };

const ratio = (): number => Math.min(Math.max(window.devicePixelRatio || 1, 1), 3);

/** A small picture of a map of the library: its own minimap, with no frame of a screen on it. */
function Picture({ mapId, name }: { mapId: string; name: string }) {
  const { maps } = useServices();
  const { state } = useLoad(() => maps.get(mapId), [maps, mapId]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const theme = useThemeVersion();
  const stored = state.status === 'ready' && state.data.ok ? state.data.value : null;

  useEffect(() => {
    const element = canvas.current;
    if (!stored || !element) return;
    const ctx = element.getContext('2d') as DrawContext | null;
    if (!ctx) return;
    const palette = readPalette(element.parentElement as HTMLElement);
    drawMinimap(ctx, stored.map, minimapFrame(stored.map, THUMBNAIL_BOX), null, palette, ratio());
  }, [stored, theme]);

  if (!stored) {
    return (
      <p class="map-thumb-note form-note">
        {state.status === 'loading' ? 'Abriendo el mapa…' : 'Sin vista previa'}
      </p>
    );
  }
  const frame = minimapFrame(stored.map, THUMBNAIL_BOX);
  const pixels = ratio();
  return (
    <canvas
      ref={canvas}
      role="img"
      aria-label={`Vista previa del mapa ${name}`}
      width={Math.round(frame.width * pixels)}
      height={Math.round(frame.height * pixels)}
      style={{ width: `${frame.width}px` }}
    />
  );
}

/** Reads the map only once it is near the screen, so a long list does not download every plan at once. */
export function MapThumbnail({ mapId, name }: { mapId: string; name: string }) {
  const { ref, near } = useNearViewport<HTMLDivElement>();
  return (
    <div ref={ref} class={near ? 'map-thumb' : 'map-thumb map-thumb-pending'}>
      {near ? <Picture mapId={mapId} name={name} /> : null}
    </div>
  );
}
