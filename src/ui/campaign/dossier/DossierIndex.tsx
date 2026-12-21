import type { Ref } from 'preact';
import type { ItemSection } from '../../../application/campaign/dossier/dossierEditor';
import type { DossierStatus } from '../../../application/campaign/dossier/dossierStatus';
import {
  generalBadge,
  generalSummary,
  type StateBadge,
  sectionSummary,
  stateBadge,
  totalsMessage,
} from '../../../application/campaign/dossier/dossierSummaryMessages';
import { StatePill } from './StatePill';
import { SECTIONS } from './sections';

export type Place = 'general' | ItemSection;

const INDEX_LABEL = 'Índice del dosier';
const GENERAL_TITLE = 'Datos generales';
const NEXT_LABEL = 'Ir al siguiente pendiente';

type Entry = {
  key: Place;
  title: string;
  short: string;
  count: number | null;
  badge: StateBadge;
  summary: string;
};

/** What the index and the chip bar list, in the order of the page: the general data, then each section. */
function indexEntries(status: DossierStatus): Entry[] {
  return [
    {
      key: 'general',
      title: GENERAL_TITLE,
      short: 'General',
      count: null,
      badge: generalBadge(status.general),
      summary: generalSummary(status.general),
    },
    ...SECTIONS.map((spec) => {
      const section = status.sections[spec.key];
      return {
        key: spec.key,
        title: spec.title,
        short: spec.title,
        count: section.count,
        badge: stateBadge(section.state, section),
        summary: sectionSummary(spec.key, section, spec),
      };
    }),
  ];
}

type Props = {
  status: DossierStatus;
  current: Place | null;
  chips: Ref<HTMLElement>;
  onGo(place: Place): void;
  onNext(): void;
};

const here = (current: Place | null, key: Place) => (current === key ? 'true' : undefined);

/** The side index on a wide screen and the bar of chips on a narrow one: the page shows one of them. */
export function DossierIndex({ status, current, chips, onGo, onNext }: Props) {
  const entries = indexEntries(status);
  const totals = totalsMessage(status);
  const pending = status.pending.length > 0;
  return (
    <>
      <nav class="dossier-index-bar" ref={chips} aria-label={`${INDEX_LABEL}, fichas`}>
        <ul>
          {entries.map((entry) => (
            <li key={entry.key}>
              <button
                type="button"
                aria-current={here(current, entry.key)}
                aria-label={`${entry.title}${entry.count === null ? '' : ` (${entry.count})`}: ${entry.badge.text}`}
                onClick={() => onGo(entry.key)}
              >
                <span aria-hidden="true" class={`dossier-dot dossier-pill-${entry.badge.state}`}>
                  {entry.badge.icon}
                </span>
                <span aria-hidden="true">
                  {entry.short}
                  {entry.count === null ? '' : ` ${entry.count}`}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </nav>
      <nav class="dossier-index-side" aria-labelledby="dossier-index-title">
        <h2 id="dossier-index-title">Índice</h2>
        <ul>
          {entries.map((entry) => (
            <li key={entry.key}>
              <button
                type="button"
                aria-current={here(current, entry.key)}
                onClick={() => onGo(entry.key)}
              >
                <span class="dossier-index-name">
                  {entry.title}
                  {entry.count === null ? '' : ` (${entry.count})`}
                </span>
                <StatePill badge={entry.badge} />
                <span class="dossier-index-summary">{entry.summary}</span>
              </button>
            </li>
          ))}
        </ul>
        <p class="dossier-index-total">{totals}</p>
        {pending ? (
          <button type="button" class="button button-quiet" onClick={onNext}>
            {NEXT_LABEL}
          </button>
        ) : null}
      </nav>
    </>
  );
}
