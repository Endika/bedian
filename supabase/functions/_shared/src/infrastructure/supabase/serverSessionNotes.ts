// Generated from src/infrastructure/supabase/serverSessionNotes.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { isObject } from '../../domain/shared/schema.ts';
import { isUuid } from '../../server/ids.ts';
import type { NotesClaim, NotesStore } from '../../server/session/ports.ts';

type Reply = PromiseLike<{ data: unknown; error: { code?: string } | null }>;

/**
 * The slice of a service-role Supabase client that keeps the notes of the open sessions. It bypasses row
 * level security, so it must only ever be built inside a server host, never in the browser bundle.
 */
export type ServerNotesApi = {
  rpc(
    fn: 'claim_session_notes',
    args: {
      p_campaign: string;
      p_min_chars: number;
      p_max_chars: number;
      p_lease_seconds: number;
    },
  ): Reply;
  rpc(
    fn: 'finish_session_notes',
    args: { p_session: string; p_lease: string; p_text: string; p_up_to: number },
  ): Reply;
};

/** How much is said before the notes are taken again: half of the turns the game master reads, so that none is lost between. */
const NOTES_MIN_CHARS = 8_000;
/** The most that is added in one call; a session with more behind catches up with the next steps. */
const NOTES_MAX_CHARS = 40_000;

const failed = (): never => {
  throw new Error('session notes call failed');
};

async function read(reply: Reply): Promise<unknown> {
  const { data, error } = await reply;
  return error ? failed() : data;
}

function claimOf(value: unknown): NotesClaim {
  if (
    !isObject(value) ||
    !isUuid(value.lease_id) ||
    !isUuid(value.session_id) ||
    typeof value.text !== 'string' ||
    typeof value.from_seq !== 'number' ||
    typeof value.to_seq !== 'number'
  ) {
    return failed();
  }
  return {
    leaseId: value.lease_id,
    sessionId: value.session_id,
    notes: value.text,
    fromSeq: value.from_seq,
    toSeq: value.to_seq,
  };
}

export function createServerSessionNotes(api: ServerNotesApi): NotesStore {
  return {
    async claim(campaignId, leaseSeconds) {
      const value = await read(
        api.rpc('claim_session_notes', {
          p_campaign: campaignId,
          p_min_chars: NOTES_MIN_CHARS,
          p_max_chars: NOTES_MAX_CHARS,
          p_lease_seconds: leaseSeconds,
        }),
      );
      return value === null ? null : claimOf(value);
    },
    async finish({ sessionId, leaseId, toSeq }, text) {
      await read(
        api.rpc('finish_session_notes', {
          p_session: sessionId,
          p_lease: leaseId,
          p_text: text,
          p_up_to: toSeq,
        }),
      );
    },
  };
}
