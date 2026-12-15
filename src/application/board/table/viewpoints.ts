import type { CampaignRole } from '../../campaign/CampaignAccess';
import type { Seat } from '../../campaign/CampaignSeats';
import { principalOf } from '../../campaign/seats';

/** The whole board, as only the game master sees it. */
export const GM_VIEWER = 'gm';
/** What the whole party sees: the view of every player at the table. */
export const PARTY_VIEWER = 'party';

export type ViewpointOption = { value: string; label: string };

const GM_VIEWPOINT_LABEL = 'Máster';
const PARTY_VIEWPOINT_LABEL = 'El grupo';

/** Where the game master may look from: the whole board, the party, and each person with a character at the table. */
export function viewpointOptions(seats: readonly Seat[]): ViewpointOption[] {
  const people = seats.flatMap((seat) => {
    const principal = principalOf(seat);
    return seat.userId !== null && principal !== null
      ? [
          {
            value: seat.userId,
            label: seat.displayName ? `${principal.name} (${seat.displayName})` : principal.name,
          },
        ]
      : [];
  });
  return [
    { value: GM_VIEWER, label: GM_VIEWPOINT_LABEL },
    { value: PARTY_VIEWER, label: PARTY_VIEWPOINT_LABEL },
    ...people,
  ];
}

/** One letter that says where the table is looked from, for the icon of a screen with no room for the name: G for the party, the initial of the label otherwise, none for a place that is not there. */
export function viewpointInitial(options: readonly ViewpointOption[], viewer: string): string {
  if (viewer === PARTY_VIEWER) return 'G';
  return (options.find((option) => option.value === viewer)?.label ?? '').charAt(0).toUpperCase();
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
