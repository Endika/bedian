import type { CampaignBoards } from './gateway/boards';
import type { BoardPlay } from './gateway/play';
import type { BoardSecrets } from './gateway/secrets';
import type { BoardTerrain } from './gateway/terrain';
import type { BoardTokens } from './gateway/tokens';

export type * from './gateway/boards';
export type * from './gateway/play';
export type * from './gateway/results';
export type * from './gateway/secrets';
export type * from './gateway/terrain';
export * from './gateway/tokens';

/**
 * Moves happen on the server, never here: the screen shows the walk, sends it, and goes back to what
 * the server says if it refuses or if there is no connection. Nothing is applied beforehand.
 */
export type BoardGateway = BoardPlay & BoardTerrain & BoardSecrets & BoardTokens & CampaignBoards;
