import { useState } from 'preact/hooks';
import { sheetTargetOf } from '../../../application/board/table/sheetTarget';
import type { Seat } from '../../../application/campaign/CampaignSeats';
import { ownCharacterToken } from '../../../application/table/ownSheet';
import type { BoardToken } from '../../../domain/board/BoardToken';

/** The sheet at hand: that of the token the person looked at, or that of their own character. */
export function useSheetShown(
  tokens: readonly BoardToken[],
  viewer: { userId: string; isGm: boolean },
  seats: readonly Seat[],
) {
  const [viewedId, setViewedId] = useState<string | null>(null);
  const own = ownCharacterToken(tokens, viewer.userId, seats);
  const viewed = tokens.find(({ id }) => id === viewedId) ?? null;
  const token = viewed ?? own;
  return {
    target: token ? sheetTargetOf(token, viewer) : null,
    view: setViewedId,
    /** The way out of the sheet of another token. */
    back:
      viewed === null || viewed.id === own?.id
        ? null
        : {
            label: own === null ? 'Cerrar la ficha' : 'Ver mi ficha',
            run: () => setViewedId(null),
          },
  };
}
