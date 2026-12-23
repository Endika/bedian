// Generated from src/server/combat/combatBody.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { boolean } from '../../domain/shared/schema.ts';
import {
  type Body,
  between,
  distinct,
  fields,
  optional,
  reader,
  uuid,
  viewer,
  where,
  whole,
} from '../body.ts';

/** The most creatures one combat starts with: what the database holds, and what the rolls of a minute allow. */
export const MAX_COMBATANTS = 100;

const MAX_ROUND = 10_000;

const attempt = { campaignId: uuid, requestKey: uuid };
const tokenIds = (min: number) => distinct(between(min, MAX_COMBATANTS, uuid));

/** The tokens that fight, and which of them are surprised: the rolls, the order and who plays what are the server's. */
export const parseStartBody = reader(
  where(
    fields({ ...attempt, tokenIds: tokenIds(1), surprised: optional(tokenIds(0), []) }),
    ({ tokenIds: fighting, surprised }) => surprised.every((id) => fighting.includes(id)),
  ),
);
export type StartBody = Body<typeof parseStartBody>;

/** The turn the caller saw, which is the one they end. */
export const parseEndTurnBody = reader(
  fields({ ...attempt, round: whole(1, MAX_ROUND), position: whole(1, MAX_ROUND) }),
);

/** Whether a creature keeps its reaction. */
export const parseHoldBody = reader(fields({ campaignId: uuid, tokenId: uuid, hold: boolean }));

export const parseViewBody = reader(
  fields({ campaignId: uuid, viewer: optional(viewer, 'party') }),
);
