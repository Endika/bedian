import type { GmMode } from '../../../domain/campaign/tableSettings';
import type { CampaignRole } from '../../campaign/CampaignAccess';
import type { Seat } from '../../campaign/CampaignSeats';
import { principalOf, sitsAtTable } from '../../campaign/seats';

export const GM_VIEWER = 'gm';
export const PARTY_VIEWER = 'party';

export type ViewpointOption = { value: string; label: string };

const GM_VIEWPOINT_LABEL = 'Máster';
const PARTY_VIEWPOINT_LABEL = 'El grupo';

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

/** G for the party, else the label's initial; empty when not there. */
export function viewpointInitial(options: readonly ViewpointOption[], viewer: string): string {
  if (viewer === PARTY_VIEWER) return 'G';
  return (options.find((option) => option.value === viewer)?.label ?? '').charAt(0).toUpperCase();
}

export function activeViewer(
  role: CampaignRole | null,
  chosen: string,
  seats: readonly Seat[],
): string {
  if (role !== 'gm') return PARTY_VIEWER;
  return viewpointOptions(seats).some((option) => option.value === chosen) ? chosen : GM_VIEWER;
}

/**
 * Game master view for who runs the game; party view in a solo AI game, so it does not open on
 * secrets. Null while the role or, with an AI master, the seats are unknown.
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
