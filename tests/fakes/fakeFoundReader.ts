import type { FoundByAi, FoundReader } from '../../src/server/board/aiFound';

/** A reader of what the party found that answers what it is given and notes what it was asked. */
export function createFakeFoundReader(answer: FoundByAi[] | null = []) {
  const asked: { boardId: string; tokenIds: string[] }[] = [];
  const read: FoundReader = async (boardId, tokenIds) => {
    asked.push({ boardId, tokenIds: [...tokenIds] });
    return answer;
  };
  return Object.assign(read, { asked });
}
