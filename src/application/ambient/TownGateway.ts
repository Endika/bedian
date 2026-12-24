import type { Town, Townsperson } from '../../domain/ambient/Town';
import type { BoardTown } from './chatter';

export type TownError = 'forbidden' | 'invalid' | 'not_ready' | 'network' | 'unknown';

export type TownResult<T> = { ok: true; value: T } | { ok: false; error: TownError };

export type ExportedTown = { campaignId: string; placeId: string; town: unknown };

/** The people of each place of a campaign, which only its game master reads and writes. */
export type TownGateway = {
  /** The people of a place, or null when nobody was written for it yet. */
  load(campaignId: string, placeId: string): Promise<TownResult<Town | null>>;
  save(campaignId: string, placeId: string, town: Town): Promise<TownResult<null>>;
  /** Everybody the game master wrote for the campaign, wherever they live. */
  everybody(campaignId: string): Promise<TownResult<Townsperson[]>>;
  /** What anybody at the table is told of the people who are in sight on a board. */
  onBoard(boardId: string): Promise<TownResult<BoardTown>>;
  /** The people of every place of the campaigns the person runs, for the export of their data. */
  exportMine(): Promise<TownResult<ExportedTown[]>>;
};
