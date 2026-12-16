import type { BoardToken } from '../../../domain/board/BoardToken';
import type { GmError, GmGateway, GmTurnAnswer } from '../../ai/GmGateway';
import type { BudgetScope } from '../../ai/TextModel';
import type { Seat } from '../CampaignSeats';
import { principalOf } from '../seats';

/** A companion of the table: the id of its character is what its turn is asked with. */
export type TableCompanion = { id: string; name: string };

/** The companions of the table in the order of their seats. */
export function tableCompanions(seats: readonly Seat[]): TableCompanion[] {
  return seats
    .filter((seat) => seat.controller === 'ai')
    .sort((first, second) => first.position - second.position)
    .flatMap((seat) => {
      const principal = principalOf(seat);
      return principal === null ? [] : [{ id: principal.id, name: principal.name }];
    });
}

export type RoundHooks = {
  /** Asked before each turn: a round that was stopped plays no more. */
  stopped(): boolean;
  started(companion: TableCompanion): void;
  played(companion: TableCompanion, answer: GmTurnAnswer): void;
};

export type RoundEnd =
  | { kind: 'done'; played: number }
  | { kind: 'stopped'; played: number }
  | {
      kind: 'failed';
      played: number;
      companion: TableCompanion;
      error: GmError;
      scope?: BudgetScope | undefined;
    };

/**
 * The turns of some companions, one after the other and each at most once: the next one is not
 * asked until the one before has answered, and the first failure ends the round, so that a budget
 * or a server that gives out is not asked again for every companion.
 */
export async function playRound(
  gm: GmGateway,
  table: { campaignId: string; boardId: string },
  companions: readonly TableCompanion[],
  hooks: RoundHooks,
): Promise<RoundEnd> {
  let played = 0;
  for (const companion of companions) {
    if (hooks.stopped()) return { kind: 'stopped', played };
    hooks.started(companion);
    const result = await gm.takeCompanionTurn({ ...table, companionId: companion.id });
    if (!result.ok)
      return {
        kind: 'failed',
        played,
        companion,
        error: result.error,
        ...(result.scope ? { scope: result.scope } : {}),
      };
    played += 1;
    hooks.played(companion, result.value);
  }
  return { kind: 'done', played };
}

/** Whether the token is the one of an AI companion: moving it is not a turn of a person. */
export const isCompanionToken = (seats: readonly Seat[], token: BoardToken): boolean =>
  seats.some((seat) => seat.controller === 'ai' && principalOf(seat)?.id === token.characterId);
