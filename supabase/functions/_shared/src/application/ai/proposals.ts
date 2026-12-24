// Generated from src/application/ai/proposals.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import {
  dictionary,
  finite,
  list,
  literal,
  nullable,
  type Parser,
  readOrNull,
  shape,
  string,
  tagged,
} from '../../domain/shared/schema.ts';
import type { NarrationBlock } from './narration.ts';

export type ProposedCall = {
  id: string;
  name: string;
  args: Readonly<Record<string, string | number | boolean | string[]>>;
};

/** What the copilot proposed for the table, which only its gm reads until they decide. */
export type Proposal = {
  id: string;
  campaignId: string;
  boardId: string;
  /** What the gm said or did to prompt it. */
  input: string | null;
  blocks: NarrationBlock[];
  calls: ProposedCall[];
  /** The names of the tokens the proposal mentions (who speaks, who moves), by id. */
  names: Readonly<Record<string, string>>;
  createdAt: string;
};

const blocks: Parser<NarrationBlock[]> = list(
  tagged<NarrationBlock>('kind', {
    narration: shape({ kind: literal('narration'), text: string }),
    speech: shape({ kind: literal('speech'), speakerId: string, text: string }),
  }),
);

const argument: Parser<string | number | boolean | string[]> = (value) => {
  if (typeof value === 'string' || typeof value === 'boolean') return value;
  if (Array.isArray(value)) return list(string)(value);
  return finite(value);
};

const call = shape({ id: string, name: string, args: dictionary(argument) });

/** The columns of `gm_proposals` that a proposal is read from. */
export const PROPOSAL_COLUMNS =
  'id, campaign_id, board_id, input, blocks, calls, names, created_at';

const proposalRow = shape({
  id: string,
  campaign_id: string,
  board_id: string,
  input: nullable(string),
  blocks,
  calls: list(call),
  names: dictionary(string),
  created_at: string,
});

/** Reads the columns of a proposal, or returns null if it is not exactly that. */
export function proposalFromRow(row: unknown): Proposal | null {
  const parsed = readOrNull(proposalRow, row);
  if (!parsed) return null;
  return {
    id: parsed.id,
    campaignId: parsed.campaign_id,
    boardId: parsed.board_id,
    input: parsed.input,
    blocks: parsed.blocks,
    calls: parsed.calls,
    names: parsed.names,
    createdAt: parsed.created_at,
  };
}
