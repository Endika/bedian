import type { ItemSection } from './dossierEditor';
import type { DossierPending, DossierStatus, SectionState, SectionStatus } from './dossierStatus';

export type StateBadge = { state: SectionState; icon: string; text: string };

const ICONS: Readonly<Record<SectionState, string>> = {
  complete: '✓',
  warnings: '▲',
  missing: '✕',
  empty: '○',
};

const plural = (n: number, one: string, many: string): string => (n === 1 ? one : many);

/** The icon and the words a state is shown with: never the colour alone. */
export function stateBadge(
  state: SectionState,
  status: { problems: number; warnings: number },
): StateBadge {
  const texts: Readonly<Record<SectionState, string>> = {
    complete: 'Completa',
    warnings: plural(status.warnings, '1 aviso', `${status.warnings} avisos`),
    missing: plural(status.problems, 'Falta 1 dato', `Faltan ${status.problems} datos`),
    empty: 'Vacía',
  };
  return { state, icon: ICONS[state], text: texts[state] };
}

const GENERAL_LABELS: Readonly<Record<string, string>> = {
  title: 'título',
  premise: 'premisa',
  hook: 'gancho',
};

export function generalBadge(status: DossierStatus['general']): StateBadge {
  return stateBadge(status.state, { problems: status.problems.length, warnings: 0 });
}

export function generalSummary(status: DossierStatus['general']): string {
  if (status.problems.length === 0) return 'Título y premisa escritos';
  const fields = status.problems.map((problem) => GENERAL_LABELS[problem.target.field!]);
  return `Revisa: ${fields.join(', ')}`;
}

/** How a section is called when it is counted, and the article that goes with it. */
export type SectionWords = { noun: string; plural: string; article: 'el' | 'la' };

const NOTICES: Readonly<
  Record<ItemSection, readonly (readonly [keyof SectionStatus['noticed'], string])[]>
> = {
  scenes: [['scene_without_place', 'sin lugar']],
  places: [
    ['place_without_map', 'sin mapa'],
    ['place_unused', 'sin uso'],
  ],
  npcs: [],
  encounters: [['encounter_without_place', 'sin lugar']],
  treasures: [],
  secrets: [],
};

const ALL_GOOD: Readonly<Partial<Record<ItemSection, string>>> = {
  scenes: 'con lugar',
  places: 'con mapa',
  encounters: 'con lugar',
};

/** «4 escenas · 1 sin lugar»: what is in the section and how much of it still needs a look. */
export function sectionSummary(
  section: ItemSection,
  status: SectionStatus,
  words: SectionWords,
): string {
  if (status.count === 0) return `Aún no hay ${words.plural}`;
  const count = `${status.count} ${plural(status.count, words.noun, words.plural)}`;
  const notes = NOTICES[section]
    .filter(([reason]) => status.noticed[reason] > 0)
    .map(([reason, text]) => `${status.noticed[reason]} ${text}`);
  const good = ALL_GOOD[section];
  if (notes.length > 0) return [count, ...notes].join(' · ');
  if (good === undefined) return count;
  const every = status.count === 1 ? '' : words.article === 'la' ? 'todas ' : 'todos ';
  return `${count} · ${every}${good}`;
}

/** «2 datos obligatorios · 3 avisos», or that all is in order. */
export function totalsMessage(status: DossierStatus): string {
  const sections = Object.values(status.sections);
  const problems =
    status.general.problems.length + sections.reduce((sum, s) => sum + s.problems, 0);
  const warnings = sections.reduce((sum, s) => sum + s.warnings, 0);
  const parts = [
    ...(problems > 0
      ? [`${problems} ${plural(problems, 'dato obligatorio', 'datos obligatorios')}`]
      : []),
    ...(warnings > 0 ? [`${warnings} ${plural(warnings, 'aviso', 'avisos')}`] : []),
  ];
  return parts.length > 0 ? parts.join(' · ') : 'Todo en orden';
}

/** The same thing is pending when it points at the same place for the same reason. */
export const pendingKey = (entry: DossierPending): string =>
  [entry.kind, entry.reason, entry.target.section, entry.target.itemId, entry.target.field].join(
    '|',
  );

/**
 * Where «go to the next» lands: the one after the last place it went to, or, if that one was
 * fixed in the meantime, the one that took its place.
 */
/** A list of pending entries known to hold at least one. */
export type SomePending = readonly [DossierPending, ...DossierPending[]];

export const hasPending = (pending: readonly DossierPending[]): pending is SomePending =>
  pending.length > 0;

export function nextPending(
  pending: SomePending,
  last: { at: number; key: string } | null,
): { at: number; entry: DossierPending } {
  if (last === null) return { at: 0, entry: pending[0] };
  const previous = pending[last.at];
  const stays = previous !== undefined && pendingKey(previous) === last.key;
  const at = (stays ? last.at + 1 : last.at) % pending.length;
  return { at, entry: pending[at]! };
}
