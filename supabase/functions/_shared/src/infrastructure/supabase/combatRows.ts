// Generated from src/infrastructure/supabase/combatRows.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { CombatEvent, SheetChange, SpentChange, TokenChange } from '../../server/combat/ports.ts';

export type Json = Record<string, unknown>;

export type EventRow = {
  actor_kind: 'person' | 'ai_gm' | 'companion';
  actor_user_id: string | null;
  actor_seat_id: string | null;
  kind: CombatEvent['kind'];
  visibility: CombatEvent['visibility'];
  audience_user_id: null;
  body: CombatEvent['body'];
};

export const toEventRow = ({ actor, kind, visibility, body }: CombatEvent): EventRow => ({
  actor_kind: actor.kind,
  actor_user_id: actor.kind === 'person' ? actor.userId : null,
  actor_seat_id: actor.kind === 'companion' ? actor.seatId : null,
  kind,
  visibility,
  audience_user_id: null,
  body,
});

export const toTokenChange = ({
  id,
  hpCurrent,
  conditions,
  exhaustion,
  deathSuccesses,
  deathFailures,
  stable,
  to,
}: TokenChange): Json => ({
  id,
  ...(hpCurrent === undefined ? {} : { hp_current: hpCurrent }),
  ...(conditions === undefined ? {} : { conditions }),
  ...(exhaustion === undefined ? {} : { exhaustion }),
  ...(deathSuccesses === undefined ? {} : { death_successes: deathSuccesses }),
  ...(deathFailures === undefined ? {} : { death_failures: deathFailures }),
  ...(stable === undefined ? {} : { stable }),
  ...(to && { x: to.x, y: to.y }),
});

export const toSheetChange = ({
  characterId,
  current,
  temporary,
  use,
  slot,
  concentration,
}: SheetChange): Json => ({
  character_id: characterId,
  ...(current === undefined ? {} : { current }),
  ...(temporary === undefined ? {} : { temporary }),
  ...(use === undefined
    ? {}
    : {
        use: {
          feature: use.counterId,
          max: use.max,
          ...(use.uses === undefined ? {} : { uses: use.uses }),
        },
      }),
  ...(slot && { slot }),
  ...(concentration && {
    concentration: {
      spell_id: concentration.spellId,
      level: concentration.level,
      ...(concentration.lasting && { lasting: concentration.lasting }),
    },
  }),
});

export const toSpentChange = ({
  tokenId,
  movedFeet,
  dashes,
  attacksMade,
  actionUsed,
  bonusUsed,
  disengaged,
  dodging,
  reactionUsed,
  surged,
  marks,
  aftermath,
}: SpentChange): Json => ({
  token_id: tokenId,
  ...(movedFeet === undefined ? {} : { moved_feet: movedFeet }),
  ...(dashes === undefined ? {} : { dashes }),
  ...(attacksMade === undefined ? {} : { attacks_made: attacksMade }),
  ...(actionUsed === undefined ? {} : { action_used: actionUsed }),
  ...(bonusUsed === undefined ? {} : { bonus_used: bonusUsed }),
  ...(disengaged === undefined ? {} : { disengaged }),
  ...(dodging === undefined ? {} : { dodging }),
  ...(reactionUsed === undefined ? {} : { reaction_used: reactionUsed }),
  ...(surged === undefined ? {} : { surged }),
  ...(marks === undefined ? {} : { marks }),
  ...(aftermath === undefined ? {} : { aftermath }),
});
