import { type ComponentChildren, Fragment } from 'preact';
import type { EditorAction } from '../../../application/campaign/dossier/dossierEditor';
import { describeIssue } from '../../../application/campaign/dossier/dossierIssueMessages';
import { itemBadge } from '../../../application/campaign/dossier/dossierItemCard';
import type {
  ItemStatus,
  SectionStatus,
} from '../../../application/campaign/dossier/dossierStatus';
import {
  sectionSummary,
  stateBadge,
} from '../../../application/campaign/dossier/dossierSummaryMessages';
import type { DossierIssue } from '../../../domain/campaign/dossier/parseDossier';
import { StatePill } from './StatePill';
import {
  cardBodyId,
  cardId,
  type FieldSpec,
  fieldId,
  itemName,
  SECRET_MARK,
  type SectionSpec,
  sectionId,
} from './sections';

/** What a person has been in: the live errors of the fields and the way to tell that one was left. */
export type LiveErrors = {
  error(itemId: string | null, field: string, path: string): string | null;
  touch(itemId: string | null, field: string): void;
};

/** What the last save found in the field, or else what its own rules say of it now. */
export const fieldIssue = (
  issue: DossierIssue | null,
  live: LiveErrors,
  itemId: string | null,
  field: string,
  path: string,
): string | null => (issue?.path === path ? describeIssue(issue) : live.error(itemId, field, path));

type Item = { id: string } & Record<string, unknown>;

function SecretMark() {
  return <span class="dossier-secret">{SECRET_MARK}</span>;
}

const limitText = (spec: FieldSpec): string =>
  `${spec.required ? 'Obligatorio. ' : ''}Hasta ${spec.max} caracteres.`;

/** One text field with its label, what it asks for and the problem `parseDossier` found in it, if it is this one. */
export function TextField({
  id,
  spec,
  value,
  issue,
  readOnly,
  onInput,
  onBlur,
}: {
  id: string;
  spec: FieldSpec;
  value: string;
  issue: string | null;
  readOnly: boolean;
  onInput(value: string): void;
  onBlur(): void;
}) {
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const shared = {
    id,
    value,
    readOnly,
    autocomplete: 'off',
    onBlur,
    'aria-required': spec.required ? ('true' as const) : undefined,
    'aria-invalid': issue ? ('true' as const) : undefined,
    'aria-describedby': issue ? `${hintId} ${errorId}` : hintId,
  };
  return (
    <div class="field">
      <label for={id}>
        {spec.label} {spec.secret ? <SecretMark /> : null}
      </label>
      <small id={hintId} class="dossier-hint">
        {spec.hint ? `${spec.hint} ` : ''}
        {limitText(spec)}
      </small>
      {spec.long ? (
        <textarea {...shared} rows={3} onInput={(event) => onInput(event.currentTarget.value)} />
      ) : (
        <input {...shared} type="text" onInput={(event) => onInput(event.currentTarget.value)} />
      )}
      {issue ? (
        <p id={errorId} class="field-error">
          {issue}
        </p>
      ) : null}
    </div>
  );
}

type SectionProps = {
  spec: SectionSpec;
  items: readonly Item[];
  open: boolean;
  status: SectionStatus;
  /** What is left in each item, in the order of `items`. */
  itemStatuses: readonly ItemStatus[];
  /** The line under the name of each item card, in the order of `items`. */
  metas: readonly string[];
  /** The one item whose card is open. */
  openId: string | null;
  onOpenItem(id: string | null): void;
  busy: boolean;
  issue: DossierIssue | null;
  live: LiveErrors;
  onToggle(open: boolean): void;
  dispatch(action: EditorAction): void;
  onAdd(): void;
  onRemove(id: string, index: number): void;
  onMove(id: string, by: -1 | 1, index: number): void;
  /** What goes in the item before the text field of that name, such as the link that belongs next to it. */
  beforeField?: ((field: string, item: Item) => ComponentChildren) | undefined;
  /** What stands in for the text fields of an item, when the section has an editor of its own for it. */
  fieldsOf?: ((item: Item, name: string, index: number) => ComponentChildren) | undefined;
  /** What goes in the item after its text fields. */
  afterFields?: ((item: Item, name: string) => ComponentChildren) | undefined;
};

const heading = (spec: SectionSpec, item: Item, index: number): string => {
  const name = itemName(spec, item);
  return `${spec.noun[0]?.toUpperCase()}${spec.noun.slice(1)} ${index + 1}${name ? `: ${name}` : ''}`;
};

export function SectionEditor({
  spec,
  items,
  open,
  status,
  itemStatuses,
  metas,
  openId,
  onOpenItem,
  busy,
  issue,
  live,
  onToggle,
  dispatch,
  onAdd,
  onRemove,
  onMove,
  beforeField,
  fieldsOf,
  afterFields,
}: SectionProps) {
  const full = items.length >= spec.max;
  const limitId = `dossier-limit-${spec.key}`;
  return (
    <details
      class="dossier-section section"
      open={open}
      onToggle={(event) => onToggle(event.currentTarget.open)}
    >
      <summary id={sectionId(spec.key)}>
        <h2>
          {spec.title} <span class="dossier-count">({items.length})</span>
        </h2>
        {spec.secret ? <SecretMark /> : null}
        <StatePill badge={stateBadge(status.state, status)} />
        <span class="dossier-summary">{sectionSummary(spec.key, status, spec)}</span>
      </summary>
      {items.length === 0 ? <p class="form-note">{spec.none}</p> : null}
      <ol class="dossier-items">
        {items.map((item, index) => {
          const name = heading(spec, item, index);
          const shown = openId === item.id;
          return (
            <li key={item.id} class="dossier-card" data-open={shown ? 'true' : undefined}>
              <h3 class="dossier-card-title">
                <button
                  id={cardId(item.id)}
                  class="dossier-card-head"
                  type="button"
                  aria-expanded={shown}
                  aria-controls={cardBodyId(item.id)}
                  onClick={() => onOpenItem(shown ? null : item.id)}
                >
                  <span class="dossier-card-number" aria-hidden="true">
                    {index + 1}
                  </span>
                  <span class="dossier-card-name">{itemName(spec, item) || spec.unnamed}</span>
                  <span class="dossier-card-meta">{metas[index]}</span>
                  <StatePill badge={itemBadge(itemStatuses[index]!)} />
                </button>
              </h3>
              <div id={cardBodyId(item.id)} class="dossier-card-body" hidden={!shown}>
                {shown ? (
                  <fieldset class="dossier-item">
                    <legend class="visually-hidden">{name}</legend>
                    {fieldsOf?.(item, name, index) ??
                      spec.fields.map((field) => (
                        <Fragment key={field.name}>
                          {beforeField?.(field.name, item)}
                          <TextField
                            id={fieldId(field.name, item.id)}
                            spec={field}
                            value={item[field.name] as string}
                            readOnly={busy}
                            issue={fieldIssue(
                              issue,
                              live,
                              item.id,
                              field.name,
                              `${spec.key}[${index}].${field.name}`,
                            )}
                            onBlur={() => live.touch(item.id, field.name)}
                            onInput={(value) =>
                              dispatch({
                                type: 'edit',
                                section: spec.key,
                                id: item.id,
                                field: field.name,
                                value,
                              })
                            }
                          />
                        </Fragment>
                      ))}
                    {afterFields?.(item, name)}
                    <div class="dossier-actions">
                      <button
                        id={`dossier-up-${item.id}`}
                        class="button button-quiet"
                        type="button"
                        disabled={index === 0}
                        aria-label={`Subir ${name}`}
                        onClick={() => onMove(item.id, -1, index)}
                      >
                        Subir
                      </button>
                      <button
                        id={`dossier-down-${item.id}`}
                        class="button button-quiet"
                        type="button"
                        disabled={index === items.length - 1}
                        aria-label={`Bajar ${name}`}
                        onClick={() => onMove(item.id, 1, index)}
                      >
                        Bajar
                      </button>
                      <button
                        id={`dossier-remove-${item.id}`}
                        class="button button-quiet"
                        type="button"
                        aria-label={`Quitar ${name}`}
                        onClick={() => onRemove(item.id, index)}
                      >
                        Quitar
                      </button>
                    </div>
                  </fieldset>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
      <p id={limitId} class="form-note">
        {full
          ? `Has llegado al máximo: ${spec.max} ${spec.plural}. Quita alguna para poder añadir otra.`
          : `Puedes tener hasta ${spec.max} ${spec.plural}.`}
      </p>
      <button
        id={`dossier-add-${spec.key}`}
        class="button"
        type="button"
        aria-disabled={full ? 'true' : undefined}
        aria-describedby={limitId}
        onClick={() => {
          if (!full) onAdd();
        }}
      >
        {spec.add}
      </button>
    </details>
  );
}
