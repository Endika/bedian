// Generated from src/domain/campaign/dossier/foeText.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
/** The parts of an encounter's `foes` text are told apart by this. */
export const FOE_SEPARATOR = '; ';

const FOE = /^([1-9]\d?) × (\S.*?)(?: \((\S[^()]*)\))?$/;

export type FoePart = {
  count: number;
  /** The creature it is. */
  name: string;
  /** Who it is in the story, when it is somebody. */
  called?: string;
};

/** One part of the `foes` text, "N × Name" or "N × Name (who it is)"; null when it is not written so. */
export function parseFoePart(part: string): FoePart | null {
  const match = FOE.exec(part);
  if (match === null) return null;
  const [, count, name, called] = match;
  return { count: Number(count), name: name as string, ...(called ? { called } : {}) };
}

/** A part of the `foes` text as `parseFoePart` reads it. */
export const foePartOf = ({ count, name, called }: FoePart): string =>
  `${count} × ${name}${called ? ` (${called})` : ''}`;
