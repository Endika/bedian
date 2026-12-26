import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { useLocation } from 'preact-iso';
import { sameJson } from '../../../../application/character/characterDto';
import {
  editIssues,
  parseCount,
  renamed,
  withExperience,
} from '../../../../application/character/sheet/edits';
import {
  DELETE_BODY,
  DELETE_FAILED,
  DELETE_TITLE,
  experienceMissing,
  RELOAD_HINT,
  RELOADED,
  SAVED,
  SAVING,
  UNSAVED,
} from '../../../../application/character/sheet/messages';
import { saveCharacter } from '../../../../application/character/sheet/save';
import { buildSheet } from '../../../../application/character/sheet/sheetModel';
import { issueMessage } from '../../../../application/character/wizard/issueMessages';
import { MAX_NAME_LENGTH } from '../../../../application/character/wizard/validate';
import { formatNumber } from '../../../../application/compendium/format';
import { levelUpPath, withBase } from '../../../../application/navigation/paths';
import { defaultPortraitOf } from '../../../../domain/character/defaultPortrait';
import type { HomebrewOrigin } from '../../../../domain/character/Homebrew';
import type { HomebrewTable } from '../../../../domain/mechanics/homebrewAtTable';
import { standardMechanics } from '../../../../domain/mechanics/MechanicsRegistry';
import type { SheetBlockId } from '../../../../domain/mechanics/SheetLayout';
import { Field } from '../../../auth/Field';
import { ConfirmDialog } from '../ConfirmDialog';
import type { BlockProps, Casting } from './blocks';
import { Combat } from './Combat';
import { Features } from './Features';
import { Equipment, Proficiencies } from './Gear';
import type { Opened } from './LoadedCharacter';
import { Personality } from './Personality';
import { PortraitSection } from './PortraitSection';
import { PrintedSheet } from './PrintedSheet';
import { Abilities, Saves, Skills } from './Scores';
import { Spells } from './Spells';
import { useGifts } from './useGifts';
import './sheet.css';

const BLOCKS: Readonly<Record<SheetBlockId, (props: BlockProps) => preact.JSX.Element>> = {
  abilities: Abilities,
  saves: Saves,
  skills: Skills,
  combat: Combat,
  features: Features,
  proficiencies: Proficiencies,
  equipment: Equipment,
  spells: Spells,
  personality: Personality,
};

const EARLIER: HomebrewOrigin = { kind: 'earlier' };

type Status =
  | { readonly kind: 'idle' }
  | { readonly kind: 'saving' }
  | { readonly kind: 'saved' }
  | { readonly kind: 'conflict'; readonly message: string }
  | { readonly kind: 'failed'; readonly message: string };

const LevelUpLink = ({
  id,
  dirty,
  campaignId = null,
}: {
  readonly id: string;
  readonly dirty: boolean;
  /** The table it is offered at, to come back to. */
  readonly campaignId?: string | null;
}) =>
  dirty ? (
    <p>Guarda los cambios para poder subir de nivel.</p>
  ) : (
    <a class="cta" href={levelUpPath(id, campaignId)}>
      Subir de nivel
    </a>
  );

function Progress({
  model,
  dirty,
  onAdd,
  id,
}: {
  readonly model: ReturnType<typeof buildSheet>;
  readonly dirty: boolean;
  readonly onAdd: (amount: number) => void;
  readonly id: string;
}) {
  const [amount, setAmount] = useState('');
  const { experience, progress } = model;
  const parsed = parseCount(amount);
  return (
    <div class="sheet-progress">
      <p>
        Experiencia: <strong>{formatNumber(experience.current)}</strong>
        {experience.next === null ? null : ` de ${formatNumber(experience.next)}`} PX
      </p>
      <div class="sheet-xp">
        <div class="sheet-number">
          <label for="xp-gained">Experiencia ganada</label>
          <input
            id="xp-gained"
            type="text"
            inputMode="numeric"
            autocomplete="off"
            value={amount}
            onInput={(event) => setAmount(event.currentTarget.value)}
          />
        </div>
        <button
          type="button"
          class="button button-quiet"
          disabled={parsed === null || parsed === 0}
          onClick={() => {
            onAdd(parsed as number);
            setAmount('');
          }}
        >
          Añadir experiencia
        </button>
      </div>
      {progress.kind === 'ready' ? <LevelUpLink id={id} dirty={dirty} /> : null}
      {progress.kind === 'needs-experience' ? (
        <p>Te {experienceMissing(progress.missing)} para subir de nivel.</p>
      ) : null}
      {progress.kind === 'max-level' ? (
        <p>Has llegado al nivel máximo: no hay más peldaños que subir.</p>
      ) : null}
    </div>
  );
}

/**
 * How the sheet is shown: as a page of its own, at the table for its owner (everything but what leaves
 * the table: renaming, experience, printing, deleting), or to the game master, who may read it and nothing else.
 */
export type SheetMode = 'page' | 'table' | 'viewing';

export function SheetView({
  profile,
  stored,
  repository,
  reload,
  reloaded,
  mode = 'page',
  onDirty,
  onSaved,
  table = null,
  origin = EARLIER,
  casting = null,
}: Opened & {
  readonly mode?: SheetMode;
  /** Told whenever the sheet gains or loses changes that are not saved. */
  readonly onDirty?: (dirty: boolean) => void;
  /** Told the new version of the character once its changes are saved. */
  readonly onSaved?: (updatedAt: string) => void;
  /** The table where it is open, whose game master decides on its homebrew items. */
  readonly table?: HomebrewTable | null;
  /** Where what is made up on it comes from: outside a campaign, from earlier games. */
  readonly origin?: HomebrewOrigin;
  /** Casting from the sheet, where the table lets it. */
  readonly casting?: Casting | null;
}) {
  const { route } = useLocation();
  const [saved, setSaved] = useState(stored);
  const [character, setCharacter] = useState(stored.character);
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const [announcement, setAnnouncement] = useState('');
  const [portrait, setPortrait] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [deleting, setDeleting] = useState<{ busy: boolean; error: string | null } | null>(null);
  const model = useMemo(
    () => buildSheet(character, profile, standardMechanics, table),
    [character, profile, table],
  );
  const gifts = useGifts(saved.character, character, mode === 'viewing');
  const issues = useMemo(() => editIssues(character), [character]);
  const dirty = !sameJson(character, saved.character);
  useEffect(() => {
    onDirty?.(dirty);
  }, [dirty]);
  useEffect(() => {
    if (reloaded) {
      (heading.current as HTMLHeadingElement).focus();
      setAnnouncement(RELOADED);
    }
  }, [reloaded]);
  const printed = useMemo(
    () => mode === 'page' && <PrintedSheet {...{ model, character, portrait }} />,
    [mode, model, character, portrait],
  );
  const props = (change: BlockProps['change']): BlockProps => ({
    model,
    character,
    profile,
    change,
    origin,
    gifts,
    casting,
    dirty,
  });
  const change: BlockProps['change'] = (edit) => {
    setCharacter(edit);
    setStatus({ kind: 'idle' });
    setAnnouncement('');
  };

  const save = async () => {
    setStatus({ kind: 'saving' });
    setAnnouncement('');
    const outcome = await saveCharacter(repository, character, saved.updatedAt);
    if (outcome.kind === 'saved') {
      setSaved({ ...saved, character: outcome.character, updatedAt: outcome.updatedAt });
      setCharacter(outcome.character);
      setStatus({ kind: 'saved' });
      onSaved?.(outcome.updatedAt);
    } else {
      setStatus(outcome);
    }
  };

  const remove = async () => {
    setDeleting({ busy: true, error: null });
    const result = await repository.delete(character.id);
    if (result.ok) route(withBase('/personajes'));
    else setDeleting({ busy: false, error: DELETE_FAILED });
  };

  const nameIssue = issues.find(({ subject }) => subject === 'name');
  const otherIssues = issues.filter(({ subject }) => subject !== 'name');

  return (
    <>
      <article class="sheet no-print">
        <header class="sheet-head">
          <h1 tabIndex={-1} ref={heading}>
            {model.name}
          </h1>
          <p class="sheet-identity">
            {model.identity.line} · Nivel {model.identity.level}
          </p>
          <PortraitSection
            repository={repository}
            characterId={character.id}
            name={model.name}
            defaultPortrait={defaultPortraitOf(character)}
            onShown={setPortrait}
          />
          {mode === 'page' ? (
            <details class="sheet-rename">
              <summary>Cambiar el nombre</summary>
              <Field
                id="character-name"
                label="Nombre del personaje"
                type="text"
                value={character.name}
                autocomplete="off"
                error={
                  nameIssue === undefined
                    ? undefined
                    : issueMessage(nameIssue, profile, character.grammaticalGender)
                }
                maxLength={MAX_NAME_LENGTH + 20}
                onInput={(name) => change((found) => renamed(found, name))}
              />
            </details>
          ) : null}
          {mode === 'page' ? (
            <Progress
              model={model}
              dirty={dirty}
              id={character.id}
              onAdd={(amount) => change((found) => withExperience(found, profile, amount))}
            />
          ) : null}
          {mode === 'table' && model.progress.kind === 'ready' ? (
            <LevelUpLink
              id={character.id}
              dirty={dirty}
              campaignId={origin.kind === 'campaign' ? origin.campaignId : null}
            />
          ) : null}
          {mode === 'viewing' ? null : (
            <div class="sheet-actions">
              <button
                type="button"
                class="button"
                disabled={!dirty || issues.length > 0 || status.kind === 'saving'}
                onClick={save}
              >
                {status.kind === 'saving' ? SAVING : 'Guardar cambios'}
              </button>
              {mode === 'page' ? (
                <>
                  <button type="button" class="button button-quiet" onClick={() => window.print()}>
                    Imprimir la ficha
                  </button>
                  <button
                    type="button"
                    class="button button-quiet"
                    onClick={() => setDeleting({ busy: false, error: null })}
                  >
                    Borrar el personaje
                  </button>
                  <a class="button button-quiet" href={withBase('/personajes')}>
                    Tus personajes
                  </a>
                </>
              ) : null}
            </div>
          )}
          <div class="sheet-status" role="status">
            {announcement}
            {status.kind === 'saved' ? SAVED : null}
            {dirty && status.kind === 'idle' ? UNSAVED : null}
          </div>
          {otherIssues.map((found) => (
            <p key={found.subject} class="form-error" role="alert">
              {issueMessage(found, profile, character.grammaticalGender)}
            </p>
          ))}
          {status.kind === 'failed' ? (
            <p class="form-error" role="alert">
              {status.message}
            </p>
          ) : null}
          {status.kind === 'conflict' ? (
            <div class="form-error" role="alert">
              <p>{status.message}</p>
              <button type="button" class="button button-quiet" onClick={reload}>
                {RELOAD_HINT}
              </button>
            </div>
          ) : null}
        </header>
        <fieldset class="sheet-grid" disabled={mode === 'viewing'}>
          {model.blocks.map((id) => {
            const Block = BLOCKS[id];
            return <Block key={id} {...props(change)} />;
          })}
        </fieldset>
        {deleting === null ? null : (
          <ConfirmDialog
            id="delete-character"
            title={DELETE_TITLE}
            body={DELETE_BODY}
            confirmLabel="Borrar para siempre"
            cancelLabel="Conservarlo"
            busy={deleting.busy}
            error={deleting.error}
            onConfirm={remove}
            onCancel={() => setDeleting(null)}
          />
        )}
      </article>
      {printed}
    </>
  );
}
