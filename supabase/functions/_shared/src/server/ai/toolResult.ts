// Generated from src/server/ai/toolResult.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { ToolCall } from './gmPorts.ts';

export type ResultData = Readonly<Record<string, string | number | boolean | null>>;

/** `detail` is for the model only; `name` is null for a tool not in the catalogue. */
export type ToolResult =
  | { id: string; name: string | null; ok: true; data: ResultData }
  | { id: string; name: string | null; ok: false; code: string; data: ResultData; detail?: string };

export const fail = (
  call: ToolCall,
  code: string,
  data: ResultData = {},
  detail?: string,
): ToolResult => ({
  id: call.id,
  name: call.name,
  ok: false,
  code,
  data,
  ...(detail === undefined ? {} : { detail }),
});

export const succeed = (call: ToolCall, data: ResultData): ToolResult => ({
  id: call.id,
  name: call.name,
  ok: true,
  data,
});

export type ToolContext = {
  userId: string;
  campaignId: string;
  boardId: string;
  /** The same on a retry of a step, so nothing is done twice. */
  callKey?: string | undefined;
};

export type ToolRunner = (context: ToolContext, call: ToolCall) => Promise<ToolResult>;
