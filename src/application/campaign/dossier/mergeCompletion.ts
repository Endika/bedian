import type { Dossier } from '../../../domain/campaign/dossier/Dossier';
import {
  DOSSIER_SECTION_NAMES,
  dossierGaps,
  isBlank,
} from '../../../domain/campaign/dossier/dossierGaps';
import { type FilledDossier, fillDossier } from '../../../domain/campaign/dossier/fillDossier';
import { dropDanglingLinks } from '../../../domain/campaign/dossier/parseDossier';

export type MergedCompletion = FilledDossier & {
  /** How many blank texts and empty links of what was already there have something now. */
  filled: number;
};

const countGaps = (dossier: Dossier): number =>
  dossierGaps(dossier).reduce((total, gap) => total + gap.fields.length, 0);

/** The proposal with, for each thing that was sent already said, what the dossier says of it now. */
const withNow = <T extends object>(sent: T, now: T, proposed: T): T => ({
  ...proposed,
  ...Object.fromEntries(
    Object.keys(sent)
      .filter((key) => !isBlank(sent[key as keyof T]))
      .map((key) => [key, now[key as keyof T]]),
  ),
});

/**
 * Puts the completion of the dossier that was `sent` into what it is `now`, as it may have been
 * edited in the meantime: what was written since stays, and what was taken away does not come back.
 */
export function mergeCompletion(sent: Dossier, now: Dossier, completed: Dossier): MergedCompletion {
  const general = ({ title, premise, hook }: Dossier) => ({ title, premise, hook });
  const sections = DOSSIER_SECTION_NAMES.map((section) => {
    const before: readonly { id: string }[] = sent[section];
    const present: readonly { id: string }[] = now[section];
    return [
      section,
      completed[section].flatMap((item) => {
        const old = before.find(({ id }) => id === item.id);
        const own = present.find(({ id }) => id === item.id);
        if (!old) return [item];
        return own ? [withNow(old, own, item)] : [];
      }),
    ];
  });
  const { dossier, added, left } = fillDossier(now, {
    ...completed,
    ...withNow(general(sent), general(now), general(completed)),
    ...Object.fromEntries(sections),
  });
  const mine = Object.fromEntries(
    DOSSIER_SECTION_NAMES.map((section) => [
      section,
      dossier[section].slice(0, now[section].length),
    ]),
  );
  return {
    dossier: dropDanglingLinks(dossier).dossier,
    added,
    left,
    filled: countGaps(now) - countGaps({ ...dossier, ...mine }),
  };
}
