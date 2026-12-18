import type { Author } from '../table/speakers';
import type { GameActor, GameEvent } from './GameEvent';

export type Opened = { total: number; success: boolean | null };

export type ChatLine = {
  seq: number;
  who: string;
  createdAt: string;
  /** Who wrote it, to give it the colour of its speaker. */
  by: Author;
} & (
  | { kind: 'action' | 'speech' | 'ooc'; text: string }
  | { kind: 'narration'; text: string }
  | {
      kind: 'roll';
      rollId: string;
      spec: string;
      purpose: string;
      sealed: true;
      hidden: 'gm' | 'self';
    }
  | ({
      kind: 'roll';
      spec: string;
      purpose: string;
      sealed: false;
      /** Who revealed it, if a gm did. */
      revealedBy: string | null;
      /** Whether only this reader may see it: a roll that is hidden from the others. */
      private: boolean;
    } & Opened)
  | ({ kind: 'reveal' } & Opened)
);

/** The events in order of number and without repeats; an event already held is replaced by the new one. */
export function mergeEvents(
  held: readonly GameEvent[],
  incoming: readonly GameEvent[],
): readonly GameEvent[] {
  const bySeq = new Map(held.map((event) => [event.seq, event]));
  for (const event of incoming) bySeq.set(event.seq, event);
  return [...bySeq.values()].sort((a, b) => a.seq - b.seq);
}

/**
 * What the chat shows. A sealed roll turns into an open one when its reveal is among the events
 * (and says who revealed it) or when this reader may read its secret; a reveal whose roll is older
 * than the page shows alone. A message said through a token carries the name of that token while it
 * is known, and the name of whoever wrote it when it is not.
 */
export function toChatLines(
  events: readonly GameEvent[],
  whoOf: (actor: GameActor) => string,
  secrets: Readonly<Record<string, Opened>> = {},
  tokenName?: (tokenId: string) => string | undefined,
): readonly ChatLine[] {
  const revealed = new Map<string, Opened & { by: string }>();
  const rolls = new Set<string>();
  for (const { content, actor } of events) {
    switch (content.kind) {
      case 'roll_revealed':
        revealed.set(content.rollId, {
          total: content.total,
          success: content.success,
          by: whoOf(actor),
        });
        break;
      case 'roll':
        rolls.add(content.rollId);
        break;
    }
  }
  return events.flatMap((event): ChatLine[] => {
    const { content } = event;
    const base = {
      seq: event.seq,
      who: whoOf(event.actor),
      createdAt: event.createdAt,
      by: { actor: event.actor },
    };
    switch (content.kind) {
      case 'message':
        return [
          {
            ...base,
            who:
              content.tokenId === undefined ? base.who : (tokenName?.(content.tokenId) ?? base.who),
            by: content.tokenId === undefined ? base.by : { ...base.by, tokenId: content.tokenId },
            kind: content.style,
            text: content.text,
          },
        ];
      case 'narration':
        return [{ ...base, kind: 'narration', text: content.text }];
      case 'speech':
        return [
          {
            ...base,
            by: { ...base.by, tokenId: content.tokenId },
            who: content.name,
            kind: 'speech',
            text: content.text,
          },
        ];
      case 'roll': {
        const { rollId, spec, purpose } = content;
        if (!content.sealed) {
          const { total, success } = content;
          return [
            {
              ...base,
              kind: 'roll',
              spec,
              purpose,
              sealed: false,
              total,
              success,
              revealedBy: null,
              private: false,
            },
          ];
        }
        const reveal = revealed.get(rollId);
        if (reveal) {
          const { total, success, by } = reveal;
          return [
            {
              ...base,
              kind: 'roll',
              spec,
              purpose,
              sealed: false,
              total,
              success,
              revealedBy: by,
              private: false,
            },
          ];
        }
        const secret = secrets[rollId];
        if (secret) {
          return [
            {
              ...base,
              kind: 'roll',
              spec,
              purpose,
              sealed: false,
              ...secret,
              revealedBy: null,
              private: true,
            },
          ];
        }
        return [
          { ...base, kind: 'roll', rollId, spec, purpose, sealed: true, hidden: content.hidden },
        ];
      }
      default:
        return rolls.has(content.rollId)
          ? []
          : [{ ...base, kind: 'reveal', total: content.total, success: content.success }];
    }
  });
}

/** The letter that stands for a speaker where there is no picture of them. */
export const portraitInitial = (name: string): string =>
  (Array.from(name.trim())[0] ?? '?').toUpperCase();
