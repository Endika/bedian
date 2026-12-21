import type { Dossier } from '../../../domain/campaign/dossier/Dossier';
import {
  type Bounds,
  DOSSIER_SECTIONS,
  DOSSIER_TEXT_BOUNDS,
  type DossierIssueReason,
  textProblem,
} from '../../../domain/campaign/dossier/parseDossier';
import { type DossierItem, ITEM_SECTIONS, type ItemSection } from './dossierEditor';

export type DossierWarning =
  'scene_without_place' | 'encounter_without_place' | 'place_without_map' | 'place_unused';

export type SectionState = 'complete' | 'warnings' | 'missing' | 'empty';

/** Where something is: `section` is null for the general data, `field` for the item as a whole. */
export type DossierTarget = {
  section: ItemSection | null;
  itemId: string | null;
  field: string | null;
};

export type DossierProblem = {
  kind: 'required';
  reason: DossierIssueReason;
  target: DossierTarget;
};
export type DossierNotice = {
  kind: 'warning';
  reason: DossierWarning;
  target: DossierTarget;
};
export type DossierPending = DossierProblem | DossierNotice;

export type ItemStatus = {
  id: string;
  problems: readonly DossierProblem[];
  warnings: readonly DossierNotice[];
};

export type SectionStatus = {
  state: SectionState;
  /** How many items the section holds. */
  count: number;
  problems: number;
  warnings: number;
  /** How many items carry each warning, for the one-line summary. */
  noticed: Readonly<Record<DossierWarning, number>>;
};

export type DossierStatus = {
  general: {
    state: 'complete' | 'missing';
    problems: readonly DossierProblem[];
  };
  sections: Readonly<Record<ItemSection, SectionStatus>>;
  items: Readonly<Record<ItemSection, readonly ItemStatus[]>>;
  /** Everything left to do, in the order of the page: the first entry is where «go to the next» starts. */
  pending: readonly DossierPending[];
};

export const WARNINGS = [
  'scene_without_place',
  'encounter_without_place',
  'place_without_map',
  'place_unused',
] as const satisfies readonly DossierWarning[];

type Rule<S extends ItemSection> = (
  item: DossierItem<S>,
  used: ReadonlySet<string | null>,
) => DossierWarning[];

const NONE = (): DossierWarning[] => [];

const RULES: { [S in ItemSection]: Rule<S> } = {
  scenes: (scene) => (scene.placeIds.length === 0 ? ['scene_without_place'] : []),
  places: (place, used) => [
    ...(place.mapId === null ? (['place_without_map'] as const) : []),
    ...(used.has(place.id) ? [] : (['place_unused'] as const)),
  ],
  npcs: NONE,
  encounters: (encounter) => (encounter.placeId === null ? ['encounter_without_place'] : []),
  treasures: NONE,
  secrets: NONE,
};

function problemsOf(
  values: object,
  bounds: Readonly<Record<string, Bounds>>,
  section: ItemSection | null,
  itemId: string | null,
): DossierProblem[] {
  return Object.entries(bounds).flatMap(([field, limits]) => {
    const reason = textProblem((values as Record<string, string>)[field]!, limits);
    return reason === null
      ? []
      : [
          {
            kind: 'required' as const,
            reason,
            target: { section, itemId, field },
          },
        ];
  });
}

function itemStatus<S extends ItemSection>(
  section: S,
  item: DossierItem<S>,
  used: ReadonlySet<string | null>,
): ItemStatus {
  const target = { section, itemId: item.id, field: null };
  return {
    id: item.id,
    problems: problemsOf(item, DOSSIER_SECTIONS[section].fields, section, item.id),
    warnings: RULES[section](item, used).map((reason) => ({
      kind: 'warning',
      reason,
      target,
    })),
  };
}

function sectionStatus(items: readonly ItemStatus[]): SectionStatus {
  const problems = items.reduce((sum, item) => sum + item.problems.length, 0);
  const warnings = items.flatMap((item) => item.warnings);
  const noticed = Object.fromEntries(
    WARNINGS.map((reason) => [reason, warnings.filter((w) => w.reason === reason).length]),
  ) as Record<DossierWarning, number>;
  let state: SectionState = 'complete';
  if (problems > 0) state = 'missing';
  else if (warnings.length > 0) state = 'warnings';
  else if (items.length === 0) state = 'empty';
  return {
    state,
    count: items.length,
    problems,
    warnings: warnings.length,
    noticed,
  };
}

/** The places that a scene or an encounter happens in. */
function usedPlaces(dossier: Dossier): ReadonlySet<string | null> {
  return new Set([
    ...dossier.scenes.flatMap((scene) => scene.placeIds),
    ...dossier.encounters.map((encounter) => encounter.placeId),
  ]);
}

/**
 * What is left to do in the dossier a person is writing: what `parseDossier` would refuse, field by
 * field, and what only deserves a warning. It never blocks saving by itself.
 */
export function dossierStatus(draft: Dossier): DossierStatus {
  const used = usedPlaces(draft);
  const general = problemsOf(draft, DOSSIER_TEXT_BOUNDS, null, null);
  const items = {} as Record<ItemSection, readonly ItemStatus[]>;
  const sections = {} as Record<ItemSection, SectionStatus>;
  const pending: DossierPending[] = [...general];
  for (const section of ITEM_SECTIONS) {
    const list = (draft[section] as readonly DossierItem<ItemSection>[]).map((item) =>
      itemStatus(section, item, used),
    );
    items[section] = list;
    sections[section] = sectionStatus(list);
    for (const item of list) pending.push(...item.problems, ...item.warnings);
  }
  return {
    general: {
      problems: general,
      state: general.length > 0 ? 'missing' : 'complete',
    },
    sections,
    items,
    pending,
  };
}
