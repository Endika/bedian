import type { ComponentProps } from 'preact';
import type { ViewAnswer } from '../../../application/board/BoardGateway';
import type { Size, View } from '../../../application/board/editor/viewport';
import type { BoardScene } from '../../../application/board/table/boardScene';
import { GM_VIEWER } from '../../../application/board/table/viewpoints';
import type { createSpeakers } from '../../../application/table/speakers';
import type { DistanceUnit } from '../../../domain/campaign/distanceUnit';
import type { BoardOverlay } from '../boardFrame';
import { PieceOverlay } from '../pieces/PieceOverlay';
import { SecretOverlay } from '../SecretOverlay';
import { SpeechBubbles } from '../SpeechBubbles';
import type { useGmTools } from '../useGmTools';
import type { usePortraits } from '../usePortraits';
import type { useSecrets } from '../useSecrets';
import type { useTableControl } from '../useTableControl';
import type { useBoardMarks } from './useBoardMarks';

type Props = {
  gm: ReturnType<typeof useGmTools>;
  control: ReturnType<typeof useTableControl>;
  marks: ReturnType<typeof useBoardMarks>;
  secrets: ReturnType<typeof useSecrets>;
  view: ViewAnswer;
  scene: BoardScene;
  /** The part of the map on screen. */
  seen: View;
  screen: Size;
  unit: DistanceUnit;
  bubbles: ComponentProps<typeof SpeechBubbles>['bubbles'];
  speakers: ReturnType<typeof createSpeakers>;
  overlay: BoardOverlay | undefined;
  portraits: ReturnType<typeof usePortraits>;
};

/** What is drawn over the map, from the pieces up: the marks of the secrets, what is said and what the table adds. */
export function StageLayers({
  gm,
  control,
  marks,
  secrets,
  view,
  scene,
  seen,
  screen,
  unit,
  bubbles,
  speakers,
  overlay,
  portraits,
}: Props) {
  const { map } = scene;
  const { marking } = gm.route;
  const { choosing } = gm.area;
  return (
    <>
      <PieceOverlay
        view={seen}
        screen={screen}
        unit={unit}
        mapWidth={map.width}
        selected={control.selected}
        inTurn={marks.inTurn}
        doors={control.doors}
        carry={control.carry}
        sent={control.sent}
        placing={gm.placing.piece ?? gm.placing.preview}
        scripted={gm.isGm ? view.tokens.filter((token) => token.ambientScript !== null) : []}
        secrets={scene.secrets}
        chosen={gm.group.chosen}
        marquee={gm.group.marquee}
        landing={gm.group.landing}
        fog={gm.fog}
        route={marking && { points: marking.points, at: marking.at, size: marking.token.size }}
        area={
          choosing && {
            cells: choosing.cells,
            at: choosing.at,
            origin: choosing.aimed && choosing.stage === 'aim' ? choosing.origin : null,
          }
        }
        hp={marks.hp}
        bars={marks.bars}
        conditions={marks.conditions}
      />
      <SecretOverlay view={seen} marks={secrets.marks} focus={secrets.focus} />
      <SpeechBubbles bubbles={bubbles} speakers={speakers} view={seen} screen={screen} />
      {overlay?.(
        view.tokens,
        {
          view: seen,
          tokens: map.tokens,
          fog: scene.fog,
          whole: view.viewer === GM_VIEWER,
          bounds: { width: map.width, height: map.height },
        },
        portraits,
      )}
    </>
  );
}
