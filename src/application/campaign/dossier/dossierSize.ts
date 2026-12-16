import type { Dossier } from '../../../domain/campaign/dossier/Dossier';
import { compactDossier, MAX_DOSSIER_BYTES } from '../../../domain/campaign/dossier/parseDossier';

/** From this share of the limit on, the editor says how much room is left. */
const NEAR = 0.8;

const encoder = new TextEncoder();

/** Rounded up, so that a dossier over the limit never reads as exactly the limit. */
const kilobytes = (bytes: number): string =>
  (Math.ceil((bytes * 10) / 1024) / 10).toFixed(1).replace('.', ',');

/** What the dossier takes of the room it may have, as a sentence, or null while there is plenty. */
export function sizeNotice(dossier: Dossier): string | null {
  const bytes = encoder.encode(JSON.stringify(compactDossier(dossier))).length;
  const limit = MAX_DOSSIER_BYTES / 1024;
  if (bytes > MAX_DOSSIER_BYTES) {
    return `El dosier pesa ${kilobytes(bytes)} KB y el máximo es ${limit} KB: acorta textos o quita elementos para poder guardarlo.`;
  }
  if (bytes >= Math.ceil(MAX_DOSSIER_BYTES * NEAR)) {
    return `El dosier ocupa ${kilobytes(bytes)} de ${limit} KB: te queda poco margen.`;
  }
  return null;
}
