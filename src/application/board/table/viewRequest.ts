import type { ViewRequest } from '../BoardGateway';

/**
 * What the table asks for a board. The party shares one view, so the game master and every player ask
 * for the same: the server answers each with what players are shown and refuses any other target to a player.
 */
export const viewRequestFor = (boardId: string): ViewRequest => ({ boardId, viewer: 'party' });
