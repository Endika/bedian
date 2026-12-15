// Generated from src/application/ai/proposals.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import {
  boolean,
  dictionary,
  list,
  literal,
  Mismatch,
  nullable,
  type Parser,
  readOrNull,
  shape,
  string,
  tagged,
} from '../character/schema.ts';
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

/** What a gm approved, as the table reads it. */
export type PublishedNarration = {
  id: string;
  blocks: NarrationBlock[];
  names: Readonly<Record<string, string>>;
  /** Whether the gm corrected the text before publishing it. */
  edited: boolean;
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
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (Array.isArray(value)) return list(string)(value);
  throw new Mismatch();
};

const call = shape({ id: string, name: string, args: dictionary(argument) });

const proposalRow = shape({
  id: string,
  campaign_id: string,
  board_id: string,
  requested_by: string,
  input: nullable(string),
  blocks,
  calls: list(call),
  names: dictionary(string),
  status: literal('pending', 'approved', 'discarded'),
  created_at: string,
  decided_at: nullable(string),
});

const narrationRow = shape({
  id: string,
  campaign_id: string,
  proposal_id: nullable(string),
  blocks,
  names: dictionary(string),
  edited: boolean,
  created_at: string,
});

/** Reads a row of `gm_proposals`, or returns null if it is not exactly that. */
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

/** Reads a row of `table_narrations`, or returns null if it is not exactly that. */
export function narrationFromRow(row: unknown): PublishedNarration | null {
  const parsed = readOrNull(narrationRow, row);
  if (!parsed) return null;
  return {
    id: parsed.id,
    blocks: parsed.blocks,
    names: parsed.names,
    edited: parsed.edited,
    createdAt: parsed.created_at,
  };
}
