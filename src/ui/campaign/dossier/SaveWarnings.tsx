export const WARNINGS_TITLE_ID = 'dossier-warnings-title';

type Props = {
  lines: readonly string[];
  more: string | null;
  onSave(): void;
  onReview(): void;
};

/** What the dossier still lacks, said before saving it: saving is allowed, but not without having been told. */
export function SaveWarnings({ lines, more, onSave, onReview }: Props) {
  return (
    <section class="dossier-save-warnings" aria-labelledby={WARNINGS_TITLE_ID}>
      <h2 id={WARNINGS_TITLE_ID} tabIndex={-1}>
        <span aria-hidden="true">▲</span> Se puede guardar, pero ten en cuenta:
      </h2>
      <ul>
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
        {more ? <li>{more}</li> : null}
      </ul>
      <div class="dossier-actions">
        <button type="button" class="button button-quiet" onClick={onReview}>
          Revisar
        </button>
        <button type="button" class="button" onClick={onSave}>
          Guardar igualmente
        </button>
      </div>
    </section>
  );
}
