// Generated from src/domain/board/encounter/foesToPlace.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { DossierFoe } from '../../campaign/dossier/Dossier.ts';
import type { MonsterIndexEntry } from '../../rules/RuleProfile.ts';
import type { BoardToken } from '../BoardToken.ts';
import { MAX_LABEL_LENGTH } from '../GridMap.ts';
import { categoryOfMonster } from '../monsterCategory.ts';
import type { WantedPiece } from './placePieces.ts';

export type Creature = Pick<MonsterIndexEntry, 'id' | 'name' | 'sizes'>;

export type FoesToPlace = {
  wanted: WantedPiece[];
  unknown: DossierFoe[];
};

function labelOf(name: string, number: number | null): string {
  const suffix = number === null ? '' : ` ${number}`;
  return `${[...name].slice(0, MAX_LABEL_LENGTH - suffix.length).join('')}${suffix}`;
}

/**
 * What the encounter asks for less the tokens of that creature already there, whoever put them.
 * Missing ones are numbered on from those, when there is more than one, and take the encounter's
 * name for them if it has one.
 */
export function foesToPlace(
  foeList: readonly DossierFoe[],
  tokens: readonly Pick<BoardToken, 'monsterId'>[],
  monsters: readonly Creature[],
): FoesToPlace {
  const asked = new Map<string, { count: number; called: string | undefined }>();
  for (const { monsterId, count, name } of foeList) {
    const before = asked.get(monsterId);
    asked.set(monsterId, {
      count: (before?.count ?? 0) + count,
      called: before?.called ?? name,
    });
  }
  const wanted: WantedPiece[] = [];
  const unknown: DossierFoe[] = [];
  for (const [monsterId, { count, called }] of asked) {
    const monster = monsters.find(({ id }) => id === monsterId);
    if (!monster) {
      unknown.push({ monsterId, count });
      continue;
    }
    const standing = tokens.filter((token) => token.monsterId === monsterId).length;
    for (let number = standing + 1; number <= count; number++) {
      wanted.push({
        label: labelOf(called ?? monster.name, count > 1 ? number : null),
        name: monster.name,
        monsterId,
        category: categoryOfMonster(monster),
      });
    }
  }
  return { wanted, unknown };
}
