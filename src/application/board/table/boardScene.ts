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

/** A token that is not what it seems to the group, and where it stands. */
export type SecretMark = {
  id: string;
  kind: 'copy' | 'disguise';
  x: number;
  y: number;
  size: number;
};

/** What the screen draws of a view: the map with the tokens and lights that are to be seen, and the fog over it. */
export type BoardScene = {
  map: GridMap;
  /** Null when the map has no fog: everything shows. */
  fog: FogShade | null;
  /** The token the person moves, the first one if they have several. */
  mine: BoardToken | null;
  /** What only the game master knows of the tokens, to mark them apart on screen; none for anyone else. */
  secrets: readonly SecretMark[];
  /** The board in words, for those who cannot see the canvas. */
  summary: string;
};

/**
 * The tokens the server lets through are filtered once more by what the party sees now: the party is
 * always shown, a foe, a neutral or a townsperson only on a cell in sight, and the scenery wherever it has
 * been explored.
 */
function isShown(token: BoardToken, states: readonly FogCellState[], width: number): boolean {
  const wanted: readonly FogCellState[] = isScenery(token) ? ['visible', 'explored'] : ['visible'];
  return footprintCells(token).some(({ x, y }) =>
    wanted.includes(states[y * width + x] as FogCellState),
  );
}

/** A prop is shown on any cell the party has seen or remembers: furniture does not move, so a room left behind keeps its look. */
const isPropShown = (prop: PlacedProp, states: readonly FogCellState[], width: number): boolean =>
  isPropKnown(prop, width, (index) => states[index] !== 'unexplored');

/**
 * A light shines when it lights a cell the party sees, even from a source out of sight, as a lamp in a
 * room seen through a door: the fog covers its glow everywhere else. One that lights only the dark or
 * the memory of a room does not. The ambient light of the map is not the light's own.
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
 * Works out what to draw of a view: the sight of the party from its tokens (the same domain functions
 * the server records the fog with), the state of each cell, and the tokens and lights left once what
 * is not in sight is taken away. That is what a player is shown, so asked as one, the view is the same
 * with the token of that player as `mine`. The game master's whole
 * board loses nothing: the fog is only shaded faintly over it, to tell what the party sees. Its lights
 * come with the id of the token that carries them and no tokens, so the tokens are put in the map
 * first and each light is drawn with its token. `userId` is the person looking, to find their own token
 * unless the view was asked as another person.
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
