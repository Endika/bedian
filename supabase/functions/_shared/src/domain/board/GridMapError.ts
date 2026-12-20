// Generated from src/domain/board/GridMapError.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
export type GridMapReason =
  | 'width-out-of-range'
  | 'height-out-of-range'
  | 'cell-feet-invalid'
  | 'grid-cell-size-invalid'
  | 'grid-offset-invalid'
  | 'edges-size-mismatch'
  | 'terrain-size-mismatch'
  | 'floor-size-mismatch'
  | 'diagonals-size-mismatch'
  | 'diagonal-invalid'
  | 'props-too-many'
  | 'prop-id-invalid'
  | 'prop-id-duplicate'
  | 'prop-unknown'
  | 'prop-rotation-invalid'
  | 'prop-outside'
  | 'prop-overlap'
  | 'zone-id-invalid'
  | 'zone-id-duplicate'
  | 'text-invalid'
  | 'zone-name-invalid'
  | 'zone-dc-invalid'
  | 'zone-skill-invalid'
  | 'zone-clue-invalid'
  | 'zone-trap-invalid'
  | 'zone-empty'
  | 'zone-cell-outside'
  | 'zone-cell-duplicate'
  | 'zone-cells-unsorted'
  | 'light-id-invalid'
  | 'light-id-duplicate'
  | 'light-outside'
  | 'light-radius-invalid'
  | 'light-color-invalid'
  | 'light-token-unknown'
  | 'token-id-invalid'
  | 'token-id-duplicate'
  | 'token-size-invalid'
  | 'token-category-invalid'
  | 'token-outside'
  | 'token-label-invalid'
  | 'token-owner-invalid'
  | 'token-side-invalid'
  | 'token-hidden-invalid'
  | 'token-monster-invalid'
  | 'token-overlap'
  | 'ambience-id-invalid'
  | 'ambience-id-duplicate'
  | 'ambience-kind-invalid'
  | 'ambience-intensity-invalid'
  | 'ambience-empty'
  | 'ambience-cell-outside'
  | 'ambience-cells-unsorted'
  | 'ambience-cell-duplicate'
  | 'ambience-overlap'
  | 'background-invalid'
  | 'fog-invalid';

/** A map that cannot be played as it is. `subject` names the part at fault (an id, an axis); the message is for logs only. */
export class GridMapError extends Error {
  readonly reason: GridMapReason;
  readonly subject: string;

  constructor(reason: GridMapReason, subject: string) {
    super(`${reason}: "${subject}"`);
    this.name = 'GridMapError';
    this.reason = reason;
    this.subject = subject;
  }
}
