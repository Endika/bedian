import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import type {
  CharacterRepository,
  StoredCharacter,
} from '../../../../application/character/CharacterRepository';
import { characterErrorMessage } from '../../../../application/character/messages';
import { withProfileCheck } from '../../../../application/character/profileChecked';
import { SHEET_LOAD_ERROR } from '../../../../application/character/sheet/messages';
import { withBase } from '../../../../application/navigation/paths';
import type { RuleProfile } from '../../../../domain/rules/RuleProfile';
import { PageHeader } from '../../../layout/PageHeader';
import { useServices } from '../../../services/ServicesProvider';
import { useLoad } from '../../compendium/useLoad';

export interface Opened {
  readonly profile: RuleProfile;
  readonly stored: StoredCharacter;
  /** The repository with the rules of the profile in front of it. */
  readonly repository: CharacterRepository;
  /** Reads the character again, dropping what was changed and not saved. */
  readonly reload: () => void;
  /** Whether the character was read again after a conflict, so that the page can say so. */
  readonly reloaded: boolean;
}

function Notice({
  title,
  children,
  role,
}: {
  readonly title: string;
  readonly children: ComponentChildren;
  readonly role: 'alert' | 'status';
}) {
  return (
    <>
      <PageHeader title={title} />
      <div class="compendium-notice" role={role}>
        {children}
      </div>
    </>
  );
}

/** Opens a character of the person with the rules of its profile, or says in plain words why it cannot be opened. */
export function LoadedCharacter({
  id,
  title,
  source = 'own',
  children,
}: {
  readonly id: string;
  readonly title: string;
  /** Whose the character is: the person's own, or one cast at a table that they run. */
  readonly source?: 'own' | 'party';
  readonly children: (opened: Opened) => ComponentChildren;
}) {
  const { characters, profiles } = useServices();
  const [reloaded, setReloaded] = useState(false);
  const { state, retry } = useLoad(async () => {
    const profile = await profiles.load();
    const repository = withProfileCheck(characters, profile);
    return {
      profile,
      repository,
      found: await (source === 'party' ? repository.getInParty(id) : repository.get(id)),
    };
  }, [id, source, profiles, characters]);

  if (state.status === 'loading') {
    return (
      <>
        <PageHeader title={title} />
        <p class="compendium-notice" role="status">
          Desenrollando el pergamino…
        </p>
      </>
    );
  }
  if (state.status === 'failed') {
    return (
      <Notice title={title} role="alert">
        <p>{SHEET_LOAD_ERROR}</p>
        <button type="button" class="cta" onClick={retry}>
          Reintentar
        </button>
      </Notice>
    );
  }
  const { profile, repository, found } = state.data;
  if (!found.ok || found.value === null) {
    const error = found.ok ? 'not_found' : found.error;
    const retryable = error === 'network' || error === 'unknown';
    return (
      <Notice title={title} role="alert">
        <p>{characterErrorMessage(error)}</p>
        {retryable ? (
          <button type="button" class="cta" onClick={retry}>
            Reintentar
          </button>
        ) : null}
        <p>
          <a href={withBase('/personajes')}>Volver a tus personajes</a>
        </p>
      </Notice>
    );
  }
  const reload = () => {
    setReloaded(true);
    retry();
  };
  return <>{children({ profile, stored: found.value, repository, reload, reloaded })}</>;
}
