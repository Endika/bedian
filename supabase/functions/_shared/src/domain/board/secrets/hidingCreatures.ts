// Generated from src/domain/board/secrets/hidingCreatures.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Notice, PerceptionPolicy } from '../../mechanics/PerceptionPolicy.ts';
import type { BoardToken } from '../BoardToken.ts';
import { footprintCells } from '../footprint.ts';
import { type GridMap, MAX_DC, MIN_DC, type Zone } from '../GridMap.ts';

/** Whether `value` is a difficulty to notice something: a whole number a zone may have. */
export const isDc = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= MIN_DC && (value as number) <= MAX_DC;

/** Whether the token hides and can be noticed: a hidden token that has a difficulty, which is the only one the party looks for. */
export const isHiding = ({ hidden, noticeDc }: Pick<BoardToken, 'hidden' | 'noticeDc'>): boolean =>
  hidden && noticeDc !== null;

/**
 * The tokens that hide, as the zones the party notices as it walks: the token is where it stands, with the difficulty it
 * was given, and its id is the one of the zone, so that what is noticed of it is kept as what is noticed of any zone. The
 * rules that decide what is noticed are those of a zone with no skill and no clue.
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

/** The map with the tokens that hide among its zones, to walk on and notice; the map itself is left as it is. */
export const withHidingZones = <M extends Pick<GridMap, 'zones' | 'width'>>(
  map: M,
  tokens: readonly BoardToken[],
): M => ({ ...map, zones: [...map.zones, ...hidingZones(tokens, map.width)] });

const EFFORTLESS: Notice = { advantage: false, disadvantage: false, penalty: 0 };

/**
 * The difficulty to notice a creature that hides with the skill bonus it has in `perception.hidingSkillId`: the passive
 * check of that skill, which is what the creature makes of hiding while nobody rolls for it, kept to the difficulties a zone may have.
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
