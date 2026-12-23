// Generated from src/server/dice/rollBody.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { MAX_DICE } from '../../domain/dice/DiceSpec.ts';
import {
  between,
  fields,
  integer,
  literal,
  mapped,
  optional,
  reader,
  string,
  where,
} from '../../domain/shared/schema.ts';
import { type Body, uuid } from '../body.ts';

const CONTROL = /\p{C}/u;

export const MAX_PURPOSE_LENGTH = 80;

/**
 * Only the known fields are read: a `seed` or a result of their own never reaches the roll.
 * A physical roll carries what each die showed, in the order of the notation, and nothing else may; it is always
 * public, since a value you have already typed cannot be committed to. Whether the faces fit the notation is the
 * handler's call.
 * A token is refused for now. When tokens exist (C11) it must be checked against the `tokens` table:
 * a foreign key, the same campaign, and controlled by the person who rolls.
 */
export const parseRollBody = reader(
  mapped(
    where(
      fields({
        campaignId: uuid,
        spec: string,
        purpose: where(
          string,
          (text) => [...text].length <= MAX_PURPOSE_LENGTH && !CONTROL.test(text),
        ),
        requestKey: uuid,
        visibility: optional(literal('public', 'gm', 'self'), 'public'),
        source: optional(literal('server', 'physical'), 'server'),
        faces: optional(between(0, MAX_DICE, integer), null),
        actorTokenId: (token) => token ?? null,
      }),
      ({ source, faces, visibility, actorTokenId }) =>
        actorTokenId === null &&
        (source === 'physical' ? faces !== null && visibility === 'public' : faces === null),
    ),
    ({ actorTokenId: _token, ...roll }) => roll,
  ),
);
export type RollBody = Body<typeof parseRollBody>;
