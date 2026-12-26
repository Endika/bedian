import type { ViewRequest } from '../BoardGateway';
import { PARTY_VIEWER } from './viewpoints';

/** The server refuses any viewer but the party to anyone but the game master. */
export const viewRequestFor = (boardId: string, viewer: string = PARTY_VIEWER): ViewRequest => ({
  boardId,
  viewer,
});
