// Generated from src/domain/board/encounter/foesToPlace.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { DossierFoe } from '../../campaign/dossier/Dossier.ts';
import type { MonsterIndexEntry } from '../../rules/RuleProfile.ts';
import type { BoardToken } from '../BoardToken.ts';
import { MAX_LABEL_LENGTH } from '../GridMap.ts';
import { categoryOfMonster } from '../monsterCategory.ts';
import type { WantedPiece } from './placePieces.ts';

/** What a bestiary has to tell of a creature for it to be put on a board. */
export type Creature = Pick<MonsterIndexEntry, 'id' | 'name' | 'sizes'>;

export type FoesToPlace = {
  /** The foes the board still lacks, each with its name. */
  wanted: WantedPiece[];
  /** The creatures of the encounter the bestiary does not have, with how many of each. */
  unknown: DossierFoe[];
};

/** The name with a number after it, the name cut where the label would be too long. */
function labelOf(name: string, number: number | null): string {
  const suffix = number === null ? '' : ` ${number}`;
  return `${[...name].slice(0, MAX_LABEL_LENGTH - suffix.length).join('')}${suffix}`;
}

/**
 * What an encounter still needs on a board: for each creature, the foes it asks for less the tokens of
 * that creature already there, whoever put them. The ones that are missing are numbered on from the
 * ones that stand, when the encounter has more than one of it, and go by the name the encounter gives them if it does. A creature the index does not know is
 * named in `unknown`.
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
