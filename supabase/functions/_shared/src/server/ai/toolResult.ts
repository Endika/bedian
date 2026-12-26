// Generated from src/server/ai/toolResult.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { ToolCall } from './gmPorts.ts';

export type ResultData = Readonly<Record<string, string | number | boolean | null>>;

/**
 * What a tool answered. `detail` is for the model only and never leaves the server; `code` is short
 * and fixed. `name` is null for a call that did not name a tool of the catalogue.
 */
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
  /**
   * Names this call, the same every time the same call of the same step is made: the keys of what it rolls and writes
   * come from it, so a step that is tried again does not do it twice. Without one the call takes a key of its own.
   */
  callKey?: string | undefined;
};

export type ToolRunner = (context: ToolContext, call: ToolCall) => Promise<ToolResult>;
