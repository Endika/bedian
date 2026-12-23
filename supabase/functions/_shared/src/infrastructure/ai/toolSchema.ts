// Generated from src/infrastructure/ai/toolSchema.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { ArgSpec, GmTool } from '../../application/ai/toolSpec.ts';
import { MAX_ID_LENGTH } from '../../domain/board/GridMap.ts';

export type JsonSchema = Record<string, unknown>;

const idSchema: JsonSchema = { type: 'string', minLength: 1, maxLength: MAX_ID_LENGTH };

function argSchema(spec: ArgSpec): JsonSchema {
  const { description } = spec;
  switch (spec.type) {
    case 'id':
      return { ...idSchema, description };
    case 'text':
      return { type: 'string', minLength: 1, maxLength: spec.maxLength, description };
    case 'integer':
      return { type: 'integer', minimum: spec.min, maximum: spec.max, description };
    case 'boolean':
      return { type: 'boolean', description };
    case 'enum':
      return { type: 'string', enum: [...spec.values], description };
    case 'dice':
      return { type: 'string', description };
    case 'scalar':
      return { anyOf: [{ type: 'string' }, { type: 'number' }, { type: 'boolean' }], description };
    case 'ids':
      return { type: 'array', items: idSchema, minItems: 1, maxItems: spec.maxItems, description };
  }
}

/** The JSON schema of the arguments of a tool, as the providers take it. */
export const toolInputSchema = (tool: GmTool): JsonSchema => ({
  type: 'object',
  properties: Object.fromEntries(
    Object.entries(tool.args).map(([name, spec]) => [name, argSchema(spec)]),
  ),
  required: Object.entries(tool.args)
    .filter(([, spec]) => spec.required)
    .map(([name]) => name),
  additionalProperties: false,
});
