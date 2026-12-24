import { useEffect, useState } from 'preact/hooks';
import { loadHomebrewTable } from '../../application/campaign/homebrewTable';
import { withProfileCheck } from '../../application/character/profileChecked';
import {
  type AttackChoice,
  attackChoices,
  type SheetState,
} from '../../application/combat/attackChoices';
import { isNoticeOf } from '../../application/table/noticeRules';
import { deriveStats } from '../../domain/character/deriveStats';
import { characterAtTable } from '../../domain/mechanics/homebrewAtTable';
import { standardMechanics } from '../../domain/mechanics/MechanicsRegistry';
import { useLiveRefresh } from '../board/useLiveRefresh';
import { useServices } from '../services/ServicesProvider';

type Attacks = { sheet: SheetState; choices: readonly AttackChoice[] };
type Read = Attacks & { characterId: string };

const LOADING: Attacks = { sheet: 'loading', choices: [] };
const FAILED: Attacks = { sheet: 'failed', choices: [] };

/**
 * The attacks of the sheet of a character, read again whenever `turn` or `sheetSaved` change and when the table is told
 * something, as what they hold may have changed meanwhile. Its homebrew items count as the table decided. `own` says whether the sheet is the person's own or one cast at a table they run.
 */
export function useWeaponAttacks(
  campaignId: string,
  characterId: string | null,
  own: boolean,
  turn: string,
  sheetSaved: string | null,
): Attacks {
  const { characters, profiles, campaigns, homebrew } = useServices();
  const [read, setRead] = useState<Read | null>(null);
  const [told, setTold] = useState(0);
  useLiveRefresh(campaignId, isNoticeOf('events'), () => setTold((count) => count + 1));

  useEffect(() => {
    if (characterId === null) return;
    let current = true;
    (async () => {
      try {
        const profile = await profiles.load();
        const repository = withProfileCheck(characters, profile);
        const found = await (own
          ? repository.get(characterId)
          : repository.getInParty(characterId));
        const character = found.ok && found.value !== null ? found.value.character : null;
        const played = character?.homebrew
          ? characterAtTable(
              character,
              await loadHomebrewTable({ campaigns, homebrew }, campaignId, characterId),
              standardMechanics.forProfile(profile).homebrew,
              profile,
            )
          : character;
        if (!current) return;
        setRead({
          characterId,
          ...(played !== null
            ? {
                sheet: 'ready',
                choices: attackChoices(deriveStats(played, profile).weaponAttacks, profile),
              }
            : FAILED),
        });
      } catch {
        if (current) setRead({ characterId, ...FAILED });
      }
    })();
    return () => {
      current = false;
    };
  }, [
    characters,
    profiles,
    campaigns,
    homebrew,
    campaignId,
    characterId,
    own,
    turn,
    sheetSaved,
    told,
  ]);

  return read !== null && read.characterId === characterId ? read : LOADING;
}
