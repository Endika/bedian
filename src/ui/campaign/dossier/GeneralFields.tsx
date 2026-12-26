import type { Desk } from './desk';
import { fieldIssue, TextField } from './SectionEditor';
import { fieldId, GENERAL_FIELDS } from './sections';

/** What the dossier says of the whole campaign, before its items. */
export function GeneralFields({ desk: { draft, busy, issue, live, change } }: { desk: Desk }) {
  return (
    <fieldset class="section dossier-general">
      <legend>Datos generales</legend>
      {GENERAL_FIELDS.map((field) => (
        <TextField
          key={field.name}
          id={fieldId(field.name)}
          spec={field}
          value={draft[field.name]}
          readOnly={busy}
          issue={fieldIssue(issue, live, null, field.name, field.name)}
          onBlur={() => live.touch(null, field.name)}
          onInput={(value) => change({ type: 'edit-general', field: field.name, value })}
        />
      ))}
    </fieldset>
  );
}
