// Generated from src/domain/campaign/dossier/foeText.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
export const FOE_SEPARATOR = '; ';

const FOE = /^([1-9]\d?) × (\S.*?)(?: \((\S[^()]*)\))?$/;

export type FoePart = {
  count: number;
  name: string;
  called?: string | undefined;
};

export function parseFoePart(part: string): FoePart | null {
  const match = FOE.exec(part);
  if (match === null) return null;
  const [, count, name, called] = match;
  return { count: Number(count), name: name as string, ...(called ? { called } : {}) };
}

export const foePartOf = ({ count, name, called }: FoePart): string =>
  `${count} × ${name}${called ? ` (${called})` : ''}`;
