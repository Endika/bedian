import type { CampaignRole } from '../../campaign/CampaignAccess';
import type { Seat } from '../../campaign/CampaignSeats';

/** The whole board, as only the game master sees it. */
export const GM_VIEWER = 'gm';
/** What the whole party sees: the view of every player at the table. */
export const PARTY_VIEWER = 'party';

export type ViewpointOption = { value: string; label: string };

export const GM_VIEWPOINT_LABEL = 'Máster';
export const PARTY_VIEWPOINT_LABEL = 'El grupo';

/** Where the game master may look from: the whole board, the party, and each person with a character at the table. */
export function viewpointOptions(seats: readonly Seat[]): ViewpointOption[] {
  const people = seats.flatMap((seat) =>
    seat.userId !== null && seat.characterName !== null
      ? [
          {
            value: seat.userId,
            label: seat.displayName
              ? `${seat.characterName} (${seat.displayName})`
              : seat.characterName,
          },
        ]
      : [],
  );
  return [
    { value: GM_VIEWER, label: GM_VIEWPOINT_LABEL },
    { value: PARTY_VIEWER, label: PARTY_VIEWPOINT_LABEL },
    ...people,
  ];
}

/**
 * Who the table asks the board as: the game master looks from where they chose, if they still can, and
 * from the master's place when the person they chose has left the table; everyone else asks as the party.
 */
export function activeViewer(
  role: CampaignRole | null,
  chosen: string,
  seats: readonly Seat[],
): string {
  if (role !== 'gm') return PARTY_VIEWER;
  return viewpointOptions(seats).some((option) => option.value === chosen) ? chosen : GM_VIEWER;
}
