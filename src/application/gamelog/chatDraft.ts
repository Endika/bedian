import { isMessageStyle, type MessageStyle } from '../../domain/gamelog/message';
import { type DraftStorage, guarded } from '../shared/draftStorage';

/** What a person has half written at a table: kept in the browser, never on the server. */
export type ChatDraft = { style: MessageStyle; text: string };

export const EMPTY_DRAFT: ChatDraft = { style: 'action', text: '' };

const PREFIX = 'bedian.chatDraft.v1';

export const chatDraftPrefix = (userId: string): string => `${PREFIX}.${userId}.`;

const keyOf = (userId: string, campaignId: string): string =>
  `${chatDraftPrefix(userId)}${campaignId}`;

export type ChatDraftStore = {
  load(): ChatDraft;
  /** An empty text removes the draft, and the style alone is not worth keeping. */
  save(draft: ChatDraft): void;
};

export function createChatDraftStore(
  storage: DraftStorage | null,
  userId: string,
  campaignId: string,
): ChatDraftStore {
  const attempt = guarded(storage);
  const key = keyOf(userId, campaignId);
  return {
    load() {
      const raw = attempt((target) => target.getItem(key), null);
      try {
        // a missing draft reads as null, which holds neither a style nor a text
        const value: unknown = JSON.parse(String(raw));
        const { style, text } = (value ?? {}) as { style?: unknown; text?: unknown };
        return isMessageStyle(style) && typeof text === 'string' ? { style, text } : EMPTY_DRAFT;
      } catch {
        return EMPTY_DRAFT;
      }
    },
    save(draft) {
      if (draft.text === '') attempt((target) => target.removeItem(key), undefined);
      else attempt((target) => target.setItem(key, JSON.stringify(draft)), undefined);
    },
  };
}
