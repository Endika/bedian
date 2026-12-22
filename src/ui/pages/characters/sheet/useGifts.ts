import { useCallback, useEffect, useState } from 'preact/hooks';
import type { HomebrewGrant } from '../../../../application/campaign/HomebrewGrants';
import type { Character } from '../../../../domain/character/Character';
import { useServices } from '../../../services/ServicesProvider';

export interface Gifts {
  /** What waits to be taken and is not on the sheet yet. */
  readonly waiting: readonly HomebrewGrant[];
  readonly failed: boolean;
  /** Whether it is gone: a refusal that does not get through leaves it there. */
  readonly refuse: (gift: HomebrewGrant) => Promise<boolean>;
}

const has = ({ homebrew = [] }: Character, { item }: HomebrewGrant): boolean =>
  homebrew.some(({ id }) => id === item.id);

/** What a game master gave to the character. One that is taken is closed once the sheet that has it is saved, so that it is never lost. */
export function useGifts(saved: Character, current: Character, reading: boolean): Gifts {
  const { homebrew } = useServices();
  const [grants, setGrants] = useState<readonly HomebrewGrant[]>([]);
  const [failed, setFailed] = useState(false);

  const close = useCallback(
    async (gift: HomebrewGrant) => {
      const closed = await homebrew.close(gift.id);
      if (closed.ok) setGrants((before) => before.filter(({ id }) => id !== gift.id));
      return closed.ok;
    },
    [homebrew],
  );

  useEffect(() => {
    if (reading) return;
    homebrew.waiting(saved.id).then((found) => {
      setFailed(!found.ok);
      if (found.ok) setGrants(found.value);
    });
  }, [homebrew, saved.id, reading]);

  useEffect(() => {
    for (const grant of grants) if (has(saved, grant)) void close(grant);
  }, [close, grants, saved]);

  return {
    waiting: grants.filter((grant) => !has(current, grant)),
    failed,
    refuse: close,
  };
}
