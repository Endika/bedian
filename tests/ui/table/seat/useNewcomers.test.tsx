import { render, waitFor } from '@testing-library/preact';
import { expect, test, vi } from 'vitest';
import type { Seat } from '../../../../src/application/campaign/CampaignSeats';
import type { Services } from '../../../../src/application/services';
import type { BoardToken } from '../../../../src/domain/board/BoardToken';
import { ServicesProvider } from '../../../../src/ui/services/ServicesProvider';
import { useNewcomers } from '../../../../src/ui/table/seat/useNewcomers';

const seat = (id: string, isMe: boolean) =>
  ({ isMe, characters: [{ id, name: id, principal: true }] }) as unknown as Seat;
const token = (characterId: string) => ({ side: 'party', characterId }) as unknown as BoardToken;

function Table({ active, tokens }: { active: boolean; tokens: readonly BoardToken[] }) {
  const seats = [seat('runa', false), seat('odei', true)];
  useNewcomers({ active, boardId: 'b', seats, tokens, isGm: false });
  return null;
}

test('brings the own character once, when the table lets it and it is missing', async () => {
  const gather = vi.fn(async () => ({ ok: true, value: { placed: 1, version: 8 } }));
  const board = { viewAs: async () => ({ ok: true, value: { version: 7 } }), gather };
  const at = (active: boolean, tokens: readonly BoardToken[]) => (
    <ServicesProvider services={{ board } as unknown as Services}>
      <Table active={active} tokens={tokens} />
    </ServicesProvider>
  );
  const { rerender } = render(at(false, [token('runa')]));
  expect(gather).not.toHaveBeenCalled();
  rerender(at(true, [token('runa')]));
  await waitFor(() => expect(gather).toHaveBeenCalledWith('b', 7));
  rerender(at(true, [token('runa')]));
  rerender(at(true, [token('runa'), token('odei')]));
  await Promise.resolve();
  expect(gather).toHaveBeenCalledTimes(1);
});
