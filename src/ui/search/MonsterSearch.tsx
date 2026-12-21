import { creatureIconId } from '../../application/assets/creatureIcon';
import { creatureImageUrl } from '../../application/assets/creatureImage';
import { type MonsterEntry, monsterListing } from '../../application/compendium/listings';
import { LOAD_ERROR } from '../../application/compendium/messages';
import { icons } from '../../content/icons';
import '../auth/forms.css';
import { useLoad } from '../pages/compendium/useLoad';
import { useServices } from '../services/ServicesProvider';
import { SearchCombobox } from './SearchCombobox';

type Props = { selectedId: string | null; onPick(monster: MonsterEntry): void };

/** The monsters of the bestiary to search and pick, loaded when it is shown and not before. */
export function MonsterSearch({ selectedId, onPick }: Props) {
  const { compendium } = useServices();
  const { state, retry } = useLoad(
    async () => monsterListing(await compendium.monsters()),
    [compendium],
  );

  if (state.status === 'failed') {
    return (
      <div class="search-notice" role="alert">
        <p>{LOAD_ERROR}</p>
        <button type="button" class="button button-quiet" onClick={retry}>
          Reintentar
        </button>
      </div>
    );
  }
  if (state.status === 'loading') {
    return (
      <p class="search-notice" role="status">
        Abriendo el bestiario…
      </p>
    );
  }
  return (
    <SearchCombobox
      label="Buscar monstruo"
      items={state.data.entries}
      keyOf={(monster) => monster.id}
      textOf={(monster) => monster.name}
      describe={(monster) => ({
        icon: creatureImageUrl(monster.id) ?? icons[creatureIconId(monster.type)].src,
        detail: monster.summary,
      })}
      selectedKey={selectedId}
      onPick={onPick}
    />
  );
}
