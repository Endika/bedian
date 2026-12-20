import type { ZoneKind } from '../../../domain/board/GridMap';
import type { SecretsAnswer } from '../BoardGateway';
import { clueLine } from './clueWords';
import { anchorOf } from './zoneCells';

/** What the person is told when their tokens find a zone of this kind that has no clue; with one, the words of the clue. */
const NOTICED: Readonly<Record<ZoneKind, string>> = {
  trap: 'Notas algo raro en el suelo',
  secret: 'Notas algo escondido por aquí',
  trigger: 'Notas algo raro por aquí',
  area: 'Notas algo raro por aquí',
};

/** What the person is told when their tokens notice a creature that hides: that something is there, and nothing of what. */
export const STIRS = 'Algo se mueve ahí';

/** What a found zone of this kind is called, to place it in words. */
const THING: Readonly<Record<ZoneKind, string>> = {
  trap: 'una trampa',
  secret: 'algo escondido',
  trigger: 'algo raro',
  area: 'algo raro',
};

/**
 * What to tell the person of what `after` found that `before` had not: nothing when there is no earlier
 * answer to compare with, so that opening the board, reloading it or changing the viewer tells nothing.
 * Only a found view can tell: the other has no business with a player.
 */
export function foundNotice(before: SecretsAnswer | null, after: SecretsAnswer): string | null {
  if (before === null || before.view !== 'found' || after.view !== 'found') return null;
  const known = new Set(before.zones.map(({ id }) => id));
  const stirred = new Set(before.stirs?.map(({ cells }) => String(cells)));
  const words = new Set([
    ...after.zones
      .filter(({ id }) => !known.has(id))
      .map(({ kind, clue }) => (clue ? clueLine(clue) : NOTICED[kind])),
    ...(after.stirs ?? []).filter(({ cells }) => !stirred.has(String(cells))).map(() => STIRS),
  ]);
  return words.size === 0 ? null : [...words].join('. ');
}

/** What the tokens have found, in words for the description of the board; nothing when nothing was. */
export function foundSummary(answer: SecretsAnswer | null, width: number): string {
  if (answer === null || answer.view !== 'found') return '';
  const placed = (thing: string, cells: readonly number[]) => {
    const { x, y } = anchorOf(cells, width);
    return `${thing} en la columna ${x + 1}, fila ${y + 1}`;
  };
  const places = [
    ...answer.zones.map(({ kind, cells, clue }) => {
      const place = placed(THING[kind], cells);
      return clue ? `${place} (${clueLine(clue)})` : place;
    }),
    ...(answer.stirs ?? []).map(({ cells }) => placed('algo que se movía', cells)),
  ];
  return places.length === 0 ? '' : `Tus fichas han notado ${places.join('; ')}.`;
}
