import type { ComponentProps } from 'preact';
import type { StoredAsset } from '../../../application/assets/AssetGateway';
import { defaultGrid } from '../../../application/board/editor/calibration';
import {
  clearBackground,
  resizeMap,
  setAmbientLight,
  setBackground,
  setGridShown,
  setWallsShown,
  toggleFog,
} from '../../../application/board/editor/EditorCommand';
import type { GridMap } from '../../../domain/board/GridMap';
import { FloatingPanel } from '../FloatingPanel';
import { AmbientLightPicker } from '../tools/AmbientLightPicker';
import { BackgroundTool } from '../tools/BackgroundTool';
import { FogSwitch } from '../tools/FogSwitch';
import { SizeForm } from '../tools/SizeForm';

export const PROPERTIES_ID = 'map-properties';

type Props = Pick<
  ComponentProps<typeof BackgroundTool>,
  'background' | 'previewing' | 'onPreview' | 'onCalibrate' | 'onRetry'
> & {
  map: GridMap;
  summary: string;
  onApply(map: GridMap): void;
  announce(text: string): void;
  onClose(): void;
};

/** The size of the map, its fog, its light and the picture behind it. */
export function MapProperties({ map, summary, onApply, announce, onClose, ...picture }: Props) {
  const uploaded = (asset: StoredAsset) => {
    onApply(setBackground(map, asset.id, defaultGrid(map, asset)));
    picture.onCalibrate();
    announce('Imagen de fondo subida. Calibra la rejilla sobre el dibujo.');
  };
  const showGrid = (on: boolean) => {
    onApply(setGridShown(map, on));
    announce(
      on
        ? 'La mesa mostrará la rejilla de Bedian.'
        : 'La mesa ya no mostrará la rejilla de Bedian, solo la de la imagen.',
    );
  };
  const showWalls = (on: boolean) => {
    onApply(setWallsShown(map, on));
    announce(
      on
        ? 'La mesa dibujará los muros de Bedian.'
        : 'La mesa ya no dibujará los muros de Bedian, solo las puertas.',
    );
  };
  const removeBackground = () => {
    onApply(clearBackground(map));
    announce('Fondo quitado.');
  };

  return (
    <FloatingPanel id={PROPERTIES_ID} title="Propiedades del mapa" onClose={onClose}>
      <p class="panel-lead">{summary}</p>
      <SizeForm
        key={`${map.width}x${map.height}`}
        width={map.width}
        height={map.height}
        onResize={(width, height) => onApply(resizeMap(map, width, height))}
      />
      <FogSwitch fog={map.fog} onToggle={() => onApply(toggleFog(map))} />
      <AmbientLightPicker
        value={map.ambientLight}
        onChange={(light) => onApply(setAmbientLight(map, light))}
      />
      <section class="panel-section" aria-labelledby="map-background-title">
        <h3 id="map-background-title">Imagen de fondo</h3>
        <BackgroundTool
          {...picture}
          map={map}
          onUploaded={uploaded}
          onGridShown={showGrid}
          onWallsShown={showWalls}
          onRemove={removeBackground}
        />
      </section>
    </FloatingPanel>
  );
}
