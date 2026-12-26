import type { DieSides } from '../../../application/dice/dieFaces';
import type { FaceLayout } from '../../../application/dice/dieLabels';

export type Paint = Pick<
  CanvasRenderingContext2D,
  | 'fillStyle'
  | 'font'
  | 'textAlign'
  | 'textBaseline'
  | 'save'
  | 'restore'
  | 'translate'
  | 'rotate'
  | 'fillText'
  | 'fillRect'
>;

export const ATLAS_SIZE = 512;
const FONT = "Cinzel, Georgia, 'Times New Roman', serif";

/** Share of a cell that the digits' height takes, by die. */
const TEXT = { 4: 0.26, 6: 0.5, 8: 0.34, 10: 0.3, 12: 0.34, 20: 0.4 } as const satisfies Record<
  DieSides,
  number
>;

export function atlasColumns(faces: number): number {
  return Math.ceil(Math.sqrt(faces));
}

export function paintAtlas(
  paint: Paint,
  sides: DieSides,
  layouts: readonly FaceLayout[],
  { body, ink }: { body: string; ink: string },
): void {
  const columns = atlasColumns(layouts.length);
  const cell = ATLAS_SIZE / columns;
  paint.fillStyle = body;
  paint.fillRect(0, 0, ATLAS_SIZE, ATLAS_SIZE);
  paint.fillStyle = ink;
  paint.textAlign = 'center';
  paint.textBaseline = 'middle';
  paint.font = `700 ${Math.round(cell * TEXT[sides])}px ${FONT}`;
  layouts.forEach((layout, index) => {
    const centerX = ((index % columns) + 0.5) * cell;
    const centerY = (Math.floor(index / columns) + 0.5) * cell;
    for (const label of layout.labels) {
      paint.save();
      paint.translate(centerX + label.x * (cell / 2), centerY - label.y * (cell / 2));
      paint.rotate(label.angle);
      paint.fillText(label.text, 0, 0);
      paint.restore();
    }
  });
}
