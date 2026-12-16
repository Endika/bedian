// Generated from src/domain/campaign/dossier/foeText.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
/** The parts of an encounter's `foes` text are told apart by this. */
export const FOE_SEPARATOR = '; ';

const FOE = /^([1-9]\d?) × (\S.*)$/;

/** One part of the `foes` text, "N × Name", as its count and its name; null when it is not written so. */
export function parseFoePart(part: string): { count: number; name: string } | null {
  const match = FOE.exec(part);
  return match === null ? null : { count: Number(match[1]), name: match[2] as string };
}
