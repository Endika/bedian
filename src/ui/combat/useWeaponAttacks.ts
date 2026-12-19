import { useEffect, useState } from 'preact/hooks';
import { withProfileCheck } from '../../application/character/profileChecked';
import {
  type AttackChoice,
  attackChoices,
  type SheetState,
} from '../../application/combat/attackChoices';
import { deriveStats } from '../../domain/character/deriveStats';
import { useServices } from '../services/ServicesProvider';

type Attacks = { sheet: SheetState; choices: readonly AttackChoice[] };
type Read = Attacks & { characterId: string };

const LOADING: Attacks = { sheet: 'loading', choices: [] };
const FAILED: Attacks = { sheet: 'failed', choices: [] };

/**
 * The attacks of the sheet of a character, read again whenever `turn` changes, as the person may have changed what
 * they hold meanwhile. `own` says whether the sheet is the person's own or one cast at a table they run.
 */
export function useWeaponAttacks(characterId: string | null, own: boolean, turn: string): Attacks {
  const { characters, profiles } = useServices();
  const [read, setRead] = useState<Read | null>(null);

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
        if (!current) return;
        setRead({
          characterId,
          ...(found.ok && found.value !== null
            ? {
                sheet: 'ready',
                choices: attackChoices(
                  deriveStats(found.value.character, profile).weaponAttacks,
                  profile.damageTypes,
                ),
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
  }, [characters, profiles, characterId, own, turn]);

  return read !== null && read.characterId === characterId ? read : LOADING;
}
