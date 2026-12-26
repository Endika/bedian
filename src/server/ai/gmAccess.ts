import type { BoardReader, CampaignRoles } from '../board/ports';

export async function isGameMasterOfBoard(
  deps: { roles: CampaignRoles; boards: BoardReader },
  userId: string,
  campaignId: string,
  boardId: string,
): Promise<boolean> {
  if ((await deps.roles.roleOf(campaignId, userId)) !== 'gm') return false;
  const board = await deps.boards.load(boardId);
  return board?.campaignId === campaignId;
}
