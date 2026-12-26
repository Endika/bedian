// Generated from src/application/ai/renderObjects.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import { cellsBetween } from '../../domain/board/distance.ts';
import type { PlacedProp } from '../../domain/board/GridMap.ts';
import { type Cover, type PropDefinition, propById } from '../../domain/board/propCatalog.ts';
import { propBox } from '../../domain/board/props.ts';
import { quote } from './promptText.ts';
import type { SceneView } from './SceneView.ts';

/** The most objects the scene lists: the nearest to the party, so a big map keeps the scene short. */
export const MAX_SCENE_PROPS = 30;

const COVER_TEXT: Readonly<Record<Cover, string>> = {
  none: 'no cover',
  half: 'half cover (+2)',
  three_quarters: 'three-quarters cover (+5)',
};

const distanceToParty = (prop: PlacedProp, party: readonly BoardToken[]): number =>
  // Stryker disable next-line ConditionalExpression,EqualityOperator: equivalent, with no party every distance is the same and the position decides
  party.length === 0
    ? 0
    : Math.min(...party.map((token) => cellsBetween(token, { x: prop.x, y: prop.y, size: 1 })));

/**
 * The objects of the scene, each with the id the game master may name it by, its top left cell, its
 * size once turned, the cover it gives and what it blocks. Only the nearest to the party are written, by
 * position, and the heading says when others are left out.
 */
export function renderObjects(scene: SceneView): string[] {
  const known =
    scene.props?.flatMap((prop) => {
      const box = propBox(prop);
      return box ? [{ prop, definition: propById(prop.propId) as PropDefinition, box }] : [];
    }) ?? [];
  if (known.length === 0) return [];
  const party = scene.tokens.filter((token) => token.side === 'party');
  const nearest = known
    .sort(
      (a, b) =>
        distanceToParty(a.prop, party) - distanceToParty(b.prop, party) ||
        a.prop.y - b.prop.y ||
        a.prop.x - b.prop.x,
    )
    .slice(0, MAX_SCENE_PROPS)
    .sort((a, b) => a.prop.y - b.prop.y || a.prop.x - b.prop.x);
  const left =
    known.length > nearest.length
      ? `, the ${nearest.length} nearest to the party of ${known.length}`
      : '';
  return [
    `Objects in sight (id, name, column and row of the top left cell, size, cover, what it blocks${left}):`,
    ...nearest.map(({ prop, definition, box }) => {
      const blocks = [
        definition.blocksMove ? 'movement' : null,
        definition.blocksSight ? 'sight' : null,
      ].filter((what) => what !== null);
      return `- ${prop.id} ${quote(definition.name)} at ${prop.x},${prop.y}, ${box.width}x${box.height}, ${COVER_TEXT[definition.cover]}${blocks.length > 0 ? `, blocks ${blocks.join(' and ')}` : ''}`;
    }),
  ];
}
