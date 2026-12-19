import type { GmMode } from '../../../domain/campaign/tableSettings';
import type { CampaignRole } from '../../campaign/CampaignAccess';
import type { Seat } from '../../campaign/CampaignSeats';
import { principalOf, sitsAtTable } from '../../campaign/seats';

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

/**
 * Where the table opens, before the person has chosen: the master's place for whoever runs the game, and
 * what the party sees for the person who plays a solo game, with an AI game master and a seat of their own,
 * so that the table does not open on what only a game master may know. `null` while it cannot be told yet:
 * the role is not known, or the game master is the AI and the seats have not answered.
 */
export function openingViewer(
  role: CampaignRole | null,
  gmMode: GmMode | null,
  seats: { seats: readonly Seat[]; answered: boolean },
): string | null {
  if (role === null) return null;
  if (role !== 'gm') return PARTY_VIEWER;
  if (gmMode !== 'ia') return GM_VIEWER;
  if (!seats.answered) return null;
  return sitsAtTable(seats.seats) ? PARTY_VIEWER : GM_VIEWER;
}
