import { type BoardToken, toMapToken } from '../../../domain/board/BoardToken';
import { type FogCellState, fogCellState } from '../../../domain/board/fog/FogMemory';
import { footprintCells } from '../../../domain/board/footprint';
import type { GridMap, Light, MapToken } from '../../../domain/board/GridMap';
import { computeVisibility } from '../../../domain/board/visibility/computeVisibility';
import { lightLevels } from '../../../domain/board/visibility/lightLevels';
import { buildOpacity, type Opacity, SIGHT_SCALE } from '../../../domain/board/visibility/opacity';
import { srdVision } from '../../../domain/mechanics/srd/srdVision';
import type { ViewAnswer } from '../BoardGateway';
import { describeMap } from '../editor/describeMap';
import { SIDE_LABELS } from '../editor/entities';
import { type FogShade, fogShadeOf } from './fogShade';

/** What the screen draws of a view: the map with the tokens and lights that are to be seen, and the fog over it. */
export type BoardScene = {
  map: GridMap;
  /** Null when the map has no fog: everything shows. */
  fog: FogShade | null;
  /** The token the person moves, the first one if they have several. */
  mine: BoardToken | null;
  /** The board in words, for those who cannot see the canvas. */
  summary: string;
};

/**
 * The tokens the server lets through are filtered once more by what the party sees now: the party is
 * always shown, a foe or a neutral only on a cell in sight, and the scenery wherever it has been explored.
 */
function isShown(token: MapToken, states: readonly FogCellState[], width: number): boolean {
  if (token.side === 'party') return true;
  const wanted: readonly FogCellState[] =
    token.side === 'ambient' ? ['visible', 'explored'] : ['visible'];
  return footprintCells(token).some(({ x, y }) =>
    wanted.includes(states[y * width + x] as FogCellState),
  );
}

/**
 * A light shines when it lights a cell the party sees, even from a source out of sight, as a lamp in a
 * room seen through a door: the fog covers its glow everywhere else. One that lights only the dark or
 * the memory of a room does not.
 */
const isSeenLight = (
  map: GridMap,
  opacity: Opacity,
  states: readonly FogCellState[],
  light: Light,
): boolean =>
  lightLevels(map, opacity, [light], srdVision).some(
    (level, index) => level !== 'dark' && states[index] === 'visible',
  );

/**
 * Works out what to draw of a view: the sight of the party from its tokens (the same domain functions
 * the server records the fog with), the state of each cell, and the tokens and lights left once what
 * is not in sight is taken away. `userId` is the person looking, to find their own token.
 */
export function buildScene(view: ViewAnswer, name: string, userId: string): BoardScene {
  const tokens = view.tokens.map(toMapToken);
  const whole: GridMap = { ...view.map, tokens };
  const mine =
    view.tokens.find((token) => token.side === 'party' && token.ownerId === userId) ?? null;
  if (!whole.fog) {
    return { map: whole, fog: null, mine, summary: summaryOf(name, whole) };
  }
  const visibility = computeVisibility(
    whole,
    tokens.filter((token) => token.side === 'party').map((token) => ({ tokenId: token.id })),
    whole.lights,
    srdVision,
  );
  const states = Array.from({ length: whole.width * whole.height }, (_, index) =>
    fogCellState(view.fog, visibility, index),
  );
  const opacity = buildOpacity(whole, SIGHT_SCALE);
  const map: GridMap = {
    ...whole,
    tokens: tokens.filter((token) => isShown(token, states, whole.width)),
    lights: whole.lights.filter((light) => isSeenLight(whole, opacity, states, light)),
  };
  return {
    map,
    fog: fogShadeOf(states, whole.width, whole.height),
    mine,
    summary: summaryOf(name, map),
  };
}

function summaryOf(name: string, map: GridMap): string {
  const shown = map.tokens.map((token) => `${token.label} (${SIDE_LABELS[token.side]})`);
  const who = shown.length === 0 ? 'Ninguna ficha a la vista.' : `A la vista: ${shown.join(', ')}.`;
  return `Tablero «${name}». ${describeMap(map)} ${who}`;
}
