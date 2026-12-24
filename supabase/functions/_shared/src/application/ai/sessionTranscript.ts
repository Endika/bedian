// Generated from src/application/ai/sessionTranscript.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { awardText } from '../gamelog/awardText.ts';
import { called, combatSpeech } from '../gamelog/combatLines.ts';
import type { GameEvent } from '../gamelog/GameEvent.ts';
import { restSummary } from '../rest/restTexts.ts';

/** A line of the record of a session as the model reads it: the event, and who said it as the name of a character. */
export type SessionLine = {
  event: GameEvent;
  /** The name of the character the speaker plays, or null when they play none. Never the name of an account. */
  author: string | null;
  /** Whether the speaker runs the table, which names a game master who plays no character. */
  runsTable: boolean;
};

/** Which reader a summary is written for: the group sees only what is for everyone, the game master all of it. */
export type Reader = 'group' | 'gm';

export const GM_NAME = 'Máster';
export const UNNAMED_NAME = 'Jugador';

/** The longest a line is told to the model: what a person wrote beyond it is cut, and says so. */
export const LINE_LIMIT = 500;

const clip = (text: string): string => {
  const letters = Array.from(text);
  return letters.length <= LINE_LIMIT ? text : `${letters.slice(0, LINE_LIMIT).join('')}…`;
};

/** What a person typed, in one line, so that none of it can pass for another line of the record. */
const typed = (text: string): string => text.replace(/\s*\n\s*/g, ' ');

const verdict = (success: boolean | null): string => {
  if (success === null) return '';
  return success ? ' (éxito)' : ' (fallo)';
};

const aside = (purpose: string): string => (purpose === '' ? '' : ` (${purpose})`);

const nameOf = ({ event, author, runsTable }: SessionLine): string => {
  if (event.actor.kind === 'ai_gm') return GM_NAME;
  return author ?? (runsTable ? GM_NAME : UNNAMED_NAME);
};

type Sealed = { who: string; spec: string; purpose: string };

/** The sealed roll of the lines with this id, so that its reveal can say whose roll it was and what it was for. */
function sealedRoll(lines: readonly SessionLine[], rollId: string): Sealed | undefined {
  for (const line of lines) {
    const { content } = line.event;
    if (content.kind === 'roll' && content.rollId === rollId) {
      return { who: nameOf(line), spec: content.spec, purpose: content.purpose };
    }
  }
  return undefined;
}

/**
 * Of the two versions of a combat line the server writes when the game master and the group are told
 * different things (they share a `twin`), the game master keeps its own and the group the one for everyone.
 * The lines the reader may not read are dropped here too, so that no caller has to remember it.
 */
function readable(reader: Reader, lines: readonly SessionLine[]): readonly SessionLine[] {
  if (reader === 'group') return lines.filter(({ event }) => event.visibility === 'all');
  const twinOf = ({ event }: SessionLine): string | undefined =>
    (event.content as { twin?: string }).twin;
  const told = new Set(
    lines.filter(({ event }) => event.visibility === 'gm').map((line) => twinOf(line)),
  );
  return lines.filter((line) => {
    const twin = twinOf(line);
    return line.event.visibility === 'gm' || twin === undefined || !told.has(twin);
  });
}

function sentence(
  reader: Reader,
  line: SessionLine,
  visible: readonly SessionLine[],
): string | null {
  const { content } = line.event;
  const who = nameOf(line);
  switch (content.kind) {
    case 'message':
      if (content.style === 'speech') return `${who} dice: ${typed(content.text)}`;
      return `${who} (${content.style === 'action' ? 'acción' : 'fuera de personaje'}): ${typed(content.text)}`;
    case 'narration':
      return `${content.speaker ?? GM_NAME} narra: ${content.text}`;
    case 'speech':
      return `${content.name} dice: ${content.text}`;
    case 'roll':
      if (!content.sealed) {
        return `${who} tira ${content.spec}${aside(content.purpose)}: ${content.total}${verdict(content.success)}`;
      }
      return reader === 'gm'
        ? `${who} tira ${content.spec} en secreto${aside(content.purpose)}`
        : null;
    case 'roll_revealed': {
      const roll = sealedRoll(visible, content.rollId);
      const result = `${content.total}${verdict(content.success)}`;
      return roll === undefined
        ? `Se revela una tirada reservada: ${result}`
        : `Se revela la tirada reservada de ${roll.who} (${roll.spec}${aside(roll.purpose)}): ${result}`;
    }
    case 'session':
    case 'gm_mode':
    case 'combat_area':
    case 'map_wanted':
      return null;
    case 'award':
      return awardText(content);
    case 'rest':
      return restSummary(content);
    default: {
      const { subject, text } = combatSpeech(content);
      return subject === undefined ? text : `${called(subject)} ${text}`;
    }
  }
}

/**
 * What one reader is told of a session, a sentence for each line in the order of the record. The group
 * reads only the lines for everyone, so nothing a game master keeps apart can reach it: not a secret line, not
 * the line of a creature it cannot see (it reads the version written for it), and not a sealed roll that was
 * never revealed, not even that it was made. The game master reads everything.
 */
export function transcriptOf(reader: Reader, lines: readonly SessionLine[]): string[] {
  const visible = readable(reader, lines);
  return visible.flatMap((line) => {
    const text = sentence(reader, line, visible);
    return text === null ? [] : [clip(text)];
  });
}
