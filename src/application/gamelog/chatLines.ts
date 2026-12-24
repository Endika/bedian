import type { GmMode } from '../../domain/campaign/tableSettings';
import { endsDay, restSummary } from '../rest/restTexts';
import type { Author } from '../table/speakers';
import { awardText } from './awardText';
import { COMBAT_BODIES } from './combatEvents';
import { called, combatSpeech, UNKNOWN_NAME } from './combatLines';
import type { GameActor, GameEvent, SessionStep } from './GameEvent';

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
  | { kind: 'session'; step: SessionStep; number: number }
  | { kind: 'gm_mode'; mode: GmMode }
  /** A rest, a hit die spent in it, and, when the rest ends the day, the day that begins. */
  | { kind: 'rest'; day: number; days: number; text: string; endsDay: boolean }
  /** What somebody got or gave up. */
  | { kind: 'award'; text: string }
  | {
      kind: 'combat';
      /** Whether the line is about someone: a seen token, a creature the viewer cannot see, or nobody. */
      subject: 'seen' | 'unseen' | 'none';
      text: string;
      /** What it comes to in a line told with others, as `CombatSpeech` says. */
      gist?: string;
    }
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
 * Where the server wrote two versions of one combat line (they share a `twin`), the one this
 * viewer may read: the game master's looking from the master's place, the party's otherwise. A
 * combat line the party was told nothing of has only the master's version, and reads the same way.
 */
function oneOfEachTwin(events: readonly GameEvent[], asGm: boolean): readonly GameEvent[] {
  const twinOf = ({ content }: GameEvent): string | undefined =>
    'twin' in content ? content.twin : undefined;
  const mastered = new Set(events.filter((event) => event.visibility === 'gm').map(twinOf));
  return events.filter((event) => {
    if (event.visibility === 'gm' && event.content.kind in COMBAT_BODIES) return asGm;
    const twin = twinOf(event);
    return twin === undefined || !(asGm && mastered.has(twin));
  });
}

/**
 * What the chat shows. A sealed roll turns into an open one when its reveal is among the events
 * (and says who revealed it) or when this reader may read its secret; a reveal whose roll is older
 * than the page shows alone. A message said through a token carries the name of that token while it
 * is known, and the name of whoever wrote it when it is not. Of two versions of one combat line,
 * only the one for this reader is shown (`asGm`: the game master looking from the master's place).
 */
export function toChatLines(
  events: readonly GameEvent[],
  whoOf: (actor: GameActor) => string,
  secrets: Readonly<Record<string, Opened>> = {},
  tokenName?: (tokenId: string) => string | undefined,
  asGm = false,
): readonly ChatLine[] {
  const shown = oneOfEachTwin(events, asGm);
  const revealed = new Map<string, Opened & { by: string }>();
  const rolls = new Set<string>();
  for (const { content, actor } of shown) {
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
  return shown.flatMap((event): ChatLine[] => {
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
      case 'session':
        return [{ ...base, kind: 'session', step: content.step, number: content.number }];
      case 'gm_mode':
        return [{ ...base, kind: 'gm_mode', mode: content.mode }];
      case 'combat_area':
      case 'map_wanted':
        return [];
      case 'award':
        return [{ ...base, kind: 'award', text: awardText(content) }];
      case 'rest':
        return [
          {
            ...base,
            kind: 'rest',
            day: content.day,
            days: content.days ?? 1,
            text: restSummary(content),
            endsDay: endsDay(content),
          },
        ];
      case 'combat':
      case 'combat_roll':
      case 'combat_effect': {
        const { subject, ...told } = combatSpeech(content);
        if (subject === undefined) return [{ ...base, kind: 'combat', subject: 'none', ...told }];
        if (subject === null) {
          return [
            {
              ...base,
              who: UNKNOWN_NAME,
              by: { actor: { kind: 'ai_gm' } },
              kind: 'combat',
              subject: 'unseen',
              ...told,
            },
          ];
        }
        return [
          {
            ...base,
            who: called(subject),
            by: { ...base.by, tokenId: subject.tokenId },
            kind: 'combat',
            subject: 'seen',
            ...told,
          },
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

/** What stands in the portrait of a line: the initial of who speaks, or a question mark for a creature not seen. */
export const portraitOf = (line: ChatLine): string =>
  // Stryker disable next-line ConditionalExpression: only a combat line has a subject, so the kind test changes nothing
  line.kind === 'combat' && line.subject === 'unseen' ? '?' : portraitInitial(line.who);
