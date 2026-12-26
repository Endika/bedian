import type { Notice, PerceptionPolicy } from '../../mechanics/PerceptionPolicy';
import type { BoardToken } from '../BoardToken';
import { footprintCells } from '../footprint';
import { MAX_DC, MIN_DC, type Zone } from '../GridMap';

export const isDc = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= MIN_DC && (value as number) <= MAX_DC;

/** The party only looks for a hidden token with a DC. */
export const isHiding = ({ hidden, noticeDc }: Pick<BoardToken, 'hidden' | 'noticeDc'>): boolean =>
  hidden && noticeDc !== null;

/**
 * The token's id is the zone's, so what is noticed of it is kept like any zone. No skill and no
 * clue.
 */
export const hidingZones = (tokens: readonly BoardToken[], width: number): Zone[] =>
  tokens.filter(isHiding).map((token) => ({
    id: token.id,
    kind: 'secret',
    name: token.label,
    dc: token.noticeDc,
    skillId: null,
    cells: footprintCells(token).map(({ x, y }) => y * width + x),
  }));

const EFFORTLESS: Notice = { advantage: false, disadvantage: false, penalty: 0 };

/**
 * The passive score of `perception.hidingSkillId`, what it makes of hiding while nobody rolls,
 * clamped to the DCs a zone may have.
 */
export const hidingDc = (
  perception: PerceptionPolicy,
  bonuses: ReadonlyMap<string, number>,
): number =>
  Math.min(
    MAX_DC,
    Math.max(
      MIN_DC,
      perception.passiveScore(bonuses.get(perception.hidingSkillId) ?? 0, EFFORTLESS),
    ),
  );
