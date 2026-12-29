import type { GmMode } from '../../domain/campaign/tableSettings';
import { endsDay, restSummary } from '../rest/restTexts';
import type { Author } from '../table/speakers';
import { awardText } from './awardText';
import { COMBAT_BODIES } from './combatEvents';
import { called, combatSpeech, UNKNOWN_NAME } from './combatLines';
import type { GameActor, GameEvent, SessionStep } from './GameEvent';
import { lostText } from './lostText';

export type Opened = { total: number; success: boolean | null };

export type ChatLine = {
  seq: number;
  who: string;
  createdAt: string;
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
      revealedBy: string | null;
      private: boolean;
    } & Opened)
  | ({ kind: 'reveal' } & Opened)
  | { kind: 'session'; step: SessionStep; number: number }
  | { kind: 'gm_mode'; mode: GmMode }
  | { kind: 'gm_lost'; text: string }
  /** `endsDay` when the rest ends the day. */
  | { kind: 'rest'; day: number; days: number; text: string; endsDay: boolean }
  | { kind: 'award'; text: string }
  | {
      kind: 'combat';
      /** A seen token, an unseen creature, or nobody. */
      subject: 'seen' | 'unseen' | 'none';
      text: string;
      gist?: string;
    }
);

/** In number order; a new copy replaces the held one. */
export function mergeEvents(
  held: readonly GameEvent[],
  incoming: readonly GameEvent[],
): readonly GameEvent[] {
  const bySeq = new Map(held.map((event) => [event.seq, event]));
  for (const event of incoming) bySeq.set(event.seq, event);
  return [...bySeq.values()].sort((a, b) => a.seq - b.seq);
}

/**
 * Of two `twin` versions: the master's from the master view, else the party's. A line with only the
 * master's version reads the same way.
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
 * A sealed roll opens when its reveal is among the events or the reader may read its secret; an
 * orphan reveal shows alone. `asGm`: viewed from the master's place.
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
      case 'gm_lost':
        return [{ ...base, kind: 'gm_lost', text: lostText(content) }];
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

export const portraitInitial = (name: string): string =>
  (Array.from(name.trim())[0] ?? '?').toUpperCase();

export const portraitOf = (line: ChatLine): string =>
  // Stryker disable next-line ConditionalExpression: only a combat line has a subject, so the kind test changes nothing
  line.kind === 'combat' && line.subject === 'unseen' ? '?' : portraitInitial(line.who);
