import { andList } from '../../shared/lists';
import type { SecretsAnswer } from '../BoardGateway';

const AFTER = 'Puedes revelar la ficha desde Secretos.';

/**
 * What to tell the game master of the creatures that hide that a token noticed since `before`: who noticed whom,
 * and where to reveal the creature, which is never done on its own. Nothing when there is no earlier answer to compare
 * with, so that opening the board, reloading it or changing the viewer tells nothing, and only the game master's own view can tell.
 */
export function hidingNotice(
  before: SecretsAnswer | null,
  after: SecretsAnswer,
  labelOf: (tokenId: string) => string,
): string | null {
  if (before === null || before.view !== 'gm' || after.view !== 'gm') return null;
  const known = new Set(
    (before.hiding ?? []).flatMap(({ tokenId, marks }) =>
      marks.filter(({ found }) => found).map((mark) => `${tokenId}/${mark.tokenId}`),
    ),
  );
  const lines = (after.hiding ?? []).flatMap(({ tokenId, name, marks }) => {
    const who = [
      ...new Set(
        marks
          .filter(({ found, tokenId: noticer }) => found && !known.has(`${tokenId}/${noticer}`))
          .map((mark) => labelOf(mark.tokenId)),
      ),
    ];
    return who.length === 0
      ? []
      : [
          `${andList(who)} ${who.length === 1 ? 'ha notado' : 'han notado'} a «${name}», que se esconde`,
        ];
  });
  return lines.length === 0 ? null : `${lines.join('. ')}. ${AFTER}`;
}
