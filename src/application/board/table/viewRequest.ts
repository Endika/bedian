import type { ViewRequest } from '../BoardGateway';
import { PARTY_VIEWER } from './viewpoints';

/**
 * What the table asks for a board. Players always ask as the party and are answered with what players
 * are shown; the game master may ask as any other viewer, and the server refuses it to anyone else.
 */
export const viewRequestFor = (boardId: string, viewer: string = PARTY_VIEWER): ViewRequest => ({
  boardId,
  viewer,
});
