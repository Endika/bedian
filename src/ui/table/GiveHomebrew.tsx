import { useRef, useState } from 'preact/hooks';
import { homebrewErrorMessage } from '../../application/campaign/homebrewMessages';
import type { DossierTreasure } from '../../domain/campaign/dossier/Dossier';
import type { Character } from '../../domain/character/Character';
import type { HomebrewItem, HomebrewOrigin } from '../../domain/character/Homebrew';
import type { RuleProfile } from '../../domain/rules/RuleProfile';
import { useProfile } from '../auth/ProfileProvider';
import { HomebrewForm } from '../pages/characters/sheet/HomebrewForm';
import { useServices } from '../services/ServicesProvider';

const UNREAD = 'No he podido leer los tesoros del dosier.';

type Props = {
  character: Character;
  profile: RuleProfile;
  origin: Extract<HomebrewOrigin, { kind: 'campaign' }>;
};

/** Where the game master makes something for a character of the table, which its owner takes from their sheet. */
export function GiveHomebrew({ character, profile, origin }: Props) {
  const { homebrew, dossiers } = useServices();
  const { displayName } = useProfile();
  const [making, setMaking] = useState(false);
  const [message, setMessage] = useState<{ role: 'status' | 'alert'; text: string } | null>(null);
  const [treasures, setTreasures] = useState<readonly DossierTreasure[]>([]);
  const [unread, setUnread] = useState(false);
  const giving = useRef(false);
  const notice = useRef<HTMLParagraphElement>(null);
  const level = character.classes.reduce((sum, one) => sum + one.level, 0);

  const give = async (item: HomebrewItem) => {
    if (giving.current) return;
    giving.current = true;
    const given = await homebrew.grant(origin.campaignId, character.id, item);
    if (given.ok) setMaking(false);
    else giving.current = false;
    setMessage(
      given.ok
        ? {
            role: 'status',
            text: `${item.name} espera en la ficha de ${character.name}, en «Creaciones».`,
          }
        : { role: 'alert', text: homebrewErrorMessage(given.error) },
    );
    notice.current?.focus();
  };

  const start = async () => {
    giving.current = false;
    setMaking(true);
    const read = await dossiers.load(origin.campaignId);
    const dossier = read.ok ? read.value?.dossier : null;
    // A campaign with no dossier has none to offer; one that is there and cannot be read is said.
    setUnread(!read.ok || (read.value !== null && read.value.dossier === null));
    setTreasures(dossier?.treasures ?? []);
  };

  return (
    <section class="table-give" aria-label={`Crear algo para ${character.name}`}>
      {making && unread ? <p class="form-note">{UNREAD}</p> : null}
      {making ? (
        <HomebrewForm
          treasures={treasures}
          profile={profile}
          level={level}
          madeBy={displayName ?? ''}
          origin={origin}
          onCancel={() => setMaking(false)}
          onMake={(item) => void give(item)}
        />
      ) : (
        <button type="button" class="button button-quiet" onClick={() => void start()}>
          Crear algo para {character.name}
        </button>
      )}
      <p class="form-note" role={message?.role ?? 'status'} tabIndex={-1} ref={notice}>
        {message?.text}
      </p>
    </section>
  );
}
