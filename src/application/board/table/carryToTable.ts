import { BOARD_NAME_MAX_LENGTH, cleanBoardName } from '../../../domain/board/boardName';
import type { CampaignSummary } from '../../campaign/CampaignAccess';
import { summaryTitle } from '../../campaign/summary';
import type { BoardGateway } from '../BoardGateway';
import { boardFailureMessage } from '../boardMessages';
import { rememberBoard } from './boardChoice';

export const BOARD_NAME_MESSAGE = `El tablero necesita un nombre de 1 a ${BOARD_NAME_MAX_LENGTH} caracteres, sin saltos de línea.`;

/** A campaign the person runs, as the choice of where to take a map shows it. */
export type CampaignOption = { id: string; title: string; tablePath: string };

export type CarryResult =
  | { ok: true; path: string }
  | { ok: false; field: 'name' | 'campaign' | null; message: string };

export const tablePath = (summary: Pick<CampaignSummary, 'kind' | 'id'>): string =>
  summary.kind === 'sandbox' ? '/mesa' : `/campanas/${summary.id}/mesa`;

/** Only the campaigns the person is gm of, in the order they come: a player cannot put a board on a table. */
export function campaignsToCarryTo(summaries: readonly CampaignSummary[]): CampaignOption[] {
  return summaries
    .filter((summary) => summary.role === 'gm')
    .map((summary) => ({
      id: summary.id,
      title: summaryTitle(summary),
      tablePath: tablePath(summary),
    }));
}

/** The name of the map, cut to what a board's name may hold. */
export function proposedBoardName(mapName: string): string {
  return cleanBoardName([...mapName].slice(0, BOARD_NAME_MAX_LENGTH).join('')) ?? '';
}

type Storage = Parameters<typeof rememberBoard>[0];

export type CarryRequest = {
  campaign: CampaignOption | undefined;
  mapId: string;
  name: string;
};

/** Copies the map to a new board of the campaign and, once it is there, makes it the board the table opens. */
export async function carryToTable(
  board: BoardGateway,
  storage: Storage,
  { campaign, mapId, name }: CarryRequest,
): Promise<CarryResult> {
  if (!campaign) {
    return { ok: false, field: 'campaign', message: 'Elige la campaña a cuya mesa lo llevas.' };
  }
  const clean = cleanBoardName(name);
  if (clean === null) return { ok: false, field: 'name', message: BOARD_NAME_MESSAGE };
  const reply = await board.create({ campaignId: campaign.id, mapId, name: clean });
  if (!reply.ok) return { ok: false, field: null, message: boardFailureMessage(reply) };
  rememberBoard(storage, campaign.id, reply.value.boardId);
  return { ok: true, path: campaign.tablePath };
}
