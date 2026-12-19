import { useEffect, useState } from 'preact/hooks';
import type { Monster } from '../../domain/rules/RuleProfile';
import { useServices } from '../services/ServicesProvider';

type Named = { id: string; name: string };

export type StatBlock = {
  /** `none` for a creature that is no monster of the book. */
  state: 'loading' | 'none' | 'failed' | 'ready';
  monster: Monster | null;
  abilities: readonly Named[];
  damageTypes: readonly Named[];
};

type Read = StatBlock & { monsterId: string | null };

const LOADING: StatBlock = { state: 'loading', monster: null, abilities: [], damageTypes: [] };

/** The stat block of a monster of the book, and the names of the abilities and damage types the profile gives. */
export function useStatBlock(monsterId: string | null): StatBlock {
  const { compendium, profiles } = useServices();
  const [read, setRead] = useState<Read | null>(null);

  useEffect(() => {
    let current = true;
    (async () => {
      try {
        const profile = await profiles.load();
        const monster = monsterId === null ? null : await compendium.monster(monsterId);
        if (!current) return;
        setRead({
          monsterId,
          monster,
          abilities: profile.abilities,
          damageTypes: profile.damageTypes,
          state: monsterId === null ? 'none' : monster === null ? 'failed' : 'ready',
        });
      } catch {
        if (current) setRead({ ...LOADING, monsterId, state: 'failed' });
      }
    })();
    return () => {
      current = false;
    };
  }, [compendium, profiles, monsterId]);

  return read !== null && read.monsterId === monsterId ? read : LOADING;
}
