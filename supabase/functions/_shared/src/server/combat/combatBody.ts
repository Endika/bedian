// Generated from src/server/combat/combatBody.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import {
  between,
  boolean,
  distinct,
  fields,
  optional,
  reader,
  where,
  whole,
} from '../../domain/shared/schema.ts';
import { type Body, uuid, viewer } from '../body.ts';

/** What the database holds and a minute's rolls allow. */
export const MAX_COMBATANTS = 100;

const MAX_ROUND = 10_000;

const attempt = { campaignId: uuid, requestKey: uuid };
const tokenIds = (min: number) => distinct(between(min, MAX_COMBATANTS, uuid));

export const parseStartBody = reader(
  where(
    fields({ ...attempt, tokenIds: tokenIds(1), surprised: optional(tokenIds(0), []) }),
    ({ tokenIds: fighting, surprised }) => surprised.every((id) => fighting.includes(id)),
  ),
);
export type StartBody = Body<typeof parseStartBody>;

export const parseEndTurnBody = reader(
  fields({ ...attempt, round: whole(1, MAX_ROUND), position: whole(1, MAX_ROUND) }),
);

export const parseHoldBody = reader(fields({ campaignId: uuid, tokenId: uuid, hold: boolean }));

export const parseViewBody = reader(
  fields({ campaignId: uuid, viewer: optional(viewer, 'party') }),
);
