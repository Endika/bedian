import type { Town, Townsperson } from '../../domain/ambient/Town';
import type { BoardTown } from './chatter';

export type TownError = 'forbidden' | 'invalid' | 'network' | 'unknown';

export type TownResult<T> = { ok: true; value: T } | { ok: false; error: TownError };

export type ExportedTown = { campaignId: string; placeId: string; town: unknown };

/** Only the game master reads and writes them. */
export type TownGateway = {
  /** Null when nobody was written for it yet. */
  load(campaignId: string, placeId: string): Promise<TownResult<Town | null>>;
  save(campaignId: string, placeId: string, town: Town): Promise<TownResult<null>>;
  everybody(campaignId: string): Promise<TownResult<Townsperson[]>>;
  /** What anybody at the table is told of those in sight. */
  onBoard(boardId: string): Promise<TownResult<BoardTown>>;
  exportMine(): Promise<TownResult<ExportedTown[]>>;
};
