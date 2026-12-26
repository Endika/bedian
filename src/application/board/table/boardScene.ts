import { type BoardToken, isScenery, toMapToken } from '../../../domain/board/BoardToken';
import { type FogCellState, fogCellState } from '../../../domain/board/fog/FogMemory';
import { footprintCells } from '../../../domain/board/footprint';
import type { GridMap, Light, PlacedProp } from '../../../domain/board/GridMap';
import { isPropKnown } from '../../../domain/board/props';
import { computeVisibility } from '../../../domain/board/visibility/computeVisibility';
import { lightLevels } from '../../../domain/board/visibility/lightLevels';
import { buildOpacity, type Opacity, SIGHT_SCALE } from '../../../domain/board/visibility/opacity';
import { srdVision } from '../../../domain/mechanics/srd/srdVision';
import type { ViewAnswer } from '../BoardGateway';
import { describeMap } from '../editor/describeMap';
import { SIDE_LABELS } from '../editor/entities';
import { type FogShade, fogShadeOf, GM_FOG_ALPHA } from './fogShade';
import { GM_VIEWER, PARTY_VIEWER } from './viewpoints';

export type SecretMark = {
  id: string;
  kind: 'copy' | 'disguise';
  x: number;
  y: number;
  size: number;
};

export type BoardScene = {
  map: GridMap;
  fog: FogShade | null;
  mine: BoardToken | null;
  secrets: readonly SecretMark[];
  summary: string;
};

/**
 * The party always shows, foes, neutrals and townsfolk only in sight, scenery wherever explored.
 */
function isShown(token: BoardToken, states: readonly FogCellState[], width: number): boolean {
  const wanted: readonly FogCellState[] = isScenery(token) ? ['visible', 'explored'] : ['visible'];
  return footprintCells(token).some(({ x, y }) =>
    wanted.includes(states[y * width + x] as FogCellState),
  );
}

/** Furniture does not move, so it also shows where only remembered. */
const isPropShown = (prop: PlacedProp, states: readonly FogCellState[], width: number): boolean =>
  isPropKnown(prop, width, (index) => states[index] !== 'unexplored');

/**
 * A light shows when it lights a cell in sight, even from a source out of sight; one lighting only
 * the dark or a remembered room does not. The ambient light does not count.
 */
const isSeenLight = (
  map: GridMap,
  opacity: Opacity,
  states: readonly FogCellState[],
  light: Light,
): boolean =>
  lightLevels(map, opacity, [light], srdVision, 'dark').some(
    (level, index) => level !== 'dark' && states[index] === 'visible',
  );

/**
 * Uses the same sight functions as the server. The game master's board loses nothing, only shaded.
 * Its lights carry their token's id but no tokens, so tokens go into the map first.
 */
export function buildScene(view: ViewAnswer, name: string, userId: string): BoardScene {
  const tokens = view.tokens.map(toMapToken);
  const whole: GridMap = { ...view.map, tokens };
  const secrets: SecretMark[] =
    view.viewer === GM_VIEWER
      ? view.tokens.flatMap(({ id, copyOf, cover, x, y, size }) => {
          const kind = copyOf !== null ? 'copy' : cover !== null ? 'disguise' : null;
          return kind === null ? [] : [{ id, kind, x, y, size }];
        })
      : [];
  const looker = view.viewer === GM_VIEWER || view.viewer === PARTY_VIEWER ? userId : view.viewer;
  const mine =
    view.tokens.find((token) => token.side === 'party' && token.ownerId === looker) ?? null;
  if (!whole.fog) {
    return { map: whole, fog: null, mine, secrets, summary: summaryOf(name, whole, secrets) };
  }
  const visibility = computeVisibility(
    whole,
    view.tokens
      .filter((token) => view.viewers.includes(token.id))
      .map((token) => ({ tokenId: token.id, senses: { darkvisionFeet: token.darkvisionFeet } })),
    whole.lights,
    srdVision,
  );
  const states = Array.from({ length: whole.width * whole.height }, (_, index) =>
    fogCellState(view.fog, visibility, index),
  );
  if (view.viewer === GM_VIEWER) {
    return {
      map: whole,
      fog: fogShadeOf(states, whole.width, whole.height, GM_FOG_ALPHA),
      mine,
      secrets,
      summary: summaryOf(name, whole, secrets),
    };
  }
  const opacity = buildOpacity(whole, SIGHT_SCALE);
  const map: GridMap = {
    ...whole,
    tokens: view.tokens.filter((token) => isShown(token, states, whole.width)).map(toMapToken),
    lights: whole.lights.filter((light) => isSeenLight(whole, opacity, states, light)),
    ...(whole.props && {
      props: whole.props.filter((prop) => isPropShown(prop, states, whole.width)),
    }),
  };
  return {
    map,
    fog: fogShadeOf(states, whole.width, whole.height),
    mine,
    secrets,
    summary: summaryOf(name, map, secrets),
  };
}

const SECRET_NOTES = { none: '', copy: ', copia', disguise: ', disfrazada' } as const;

function summaryOf(name: string, map: GridMap, secrets: readonly SecretMark[]): string {
  const kinds = new Map(secrets.map(({ id, kind }) => [id, kind]));
  const shown = map.tokens.map(
    (token) =>
      `${token.label} (${SIDE_LABELS[token.side]}${token.hidden ? ', oculta' : ''}${SECRET_NOTES[kinds.get(token.id) ?? 'none']})`,
  );
  const who = shown.length === 0 ? 'Ninguna ficha a la vista.' : `A la vista: ${shown.join(', ')}.`;
  return `Tablero «${name}». ${describeMap(map)} ${who}`;
}
