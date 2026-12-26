import { MAX_DICE } from '../../domain/dice/DiceSpec';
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
} from '../../domain/shared/schema';
import { type Body, uuid } from '../body';

const CONTROL = /\p{C}/u;

export const MAX_PURPOSE_LENGTH = 80;

/** Physical rolls are public: a typed value cannot be committed to. */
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
