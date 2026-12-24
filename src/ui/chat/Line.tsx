import type { ComponentChildren } from 'preact';
import { type ChatLine, portraitOf } from '../../application/gamelog/chatLines';
import { fullStamp, sessionLabel } from '../../application/gamelog/days';
import { gmModeLabel } from '../../application/gamelog/modeLabel';
import { restSeparator } from '../../application/rest/restTexts';
import type { Speakers } from '../../application/table/speakers';
import { FAILURE_LABEL, SUCCESS_LABEL } from '../dice/verdicts';
import { Icon } from '../layout/icons';

const timeOf = (iso: string): string =>
  new Date(iso).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });

/** What parts the chat in two: its name across the list, and what is told under it. */
const Separator = ({ label, children }: { label: string | null; children?: ComponentChildren }) => (
  <li role="none" class="chat-day-item">
    {label === null ? null : (
      // biome-ignore lint/a11y/useSemanticElements: an hr cannot hold the visible name of what begins
      <div class="chat-day chat-session" role="separator" aria-label={label}>
        {label}
      </div>
    )}
    {children}
  </li>
);

type LineProps = {
  line: ChatLine;
  speakers: Speakers;
  now: () => Date;
  /** The picture of whoever speaks, when the line was said through a token that has one. */
  face?: HTMLImageElement | undefined;
};

/** One line of the chat, told as what it is: something done, said, rolled or begun. */
export function Line({ line, speakers, now, face }: LineProps) {
  const look = speakers.ofAuthor(line.by);
  const portrait = (
    <span class="chat-portrait" data-tint={look.tint} aria-hidden="true">
      {face ? <img src={face.src} alt="" /> : portraitOf(line)}
    </span>
  );
  const name = (text: string) => (
    <>
      <strong class="chat-name" data-tint={look.tint}>
        {text}
      </strong>
      {look.you ? <small class="chat-you"> (tú)</small> : null}
    </>
  );
  const time = (
    <time dateTime={line.createdAt} title={fullStamp(line.createdAt)}>
      {timeOf(line.createdAt)}
    </time>
  );
  switch (line.kind) {
    case 'session':
      return <Separator label={sessionLabel(line, now())} />;
    case 'gm_mode':
      return <Separator label={gmModeLabel(line.mode)} />;
    case 'rest':
      return (
        <Separator label={line.endsDay ? restSeparator(line.day, line.days) : null}>
          <p class="chat-rest">{line.text}</p>
        </Separator>
      );
    case 'award':
      return (
        <Separator label={null}>
          <p class="chat-rest">{line.text}</p>
        </Separator>
      );
    case 'action':
      return (
        <li class="chat-line chat-action">
          {portrait}
          {time}{' '}
          <em>
            {name(line.who)} {line.text}
          </em>
        </li>
      );
    case 'speech':
      return (
        <li class="chat-line chat-speech">
          {portrait}
          {time} {name(`${line.who}:`)} «{line.text}»
        </li>
      );
    case 'ooc':
      return (
        <li class="chat-line chat-ooc">
          {portrait}
          {time} <span>(fuera de personaje) </span>
          {name(`${line.who}:`)} {line.text}
        </li>
      );
    case 'narration':
      return (
        <li class="chat-line chat-narration">
          {time} {line.text}
        </li>
      );
    case 'combat':
      return line.subject === 'none' ? (
        <li class="chat-line chat-combat chat-combat-marker">
          {time} <strong>{line.text}</strong>
        </li>
      ) : (
        <li class="chat-line chat-combat">
          {portrait}
          {time} {name(line.who)} {line.text}
        </li>
      );
    case 'reveal':
      return (
        <li class="chat-line chat-roll">
          <Icon name="d20" size={16} />
          {time} {line.who} ha revelado una tirada oculta: <strong>{line.total}</strong>.
        </li>
      );
    case 'roll':
      return line.sealed ? (
        <li class="chat-line chat-roll chat-roll-sealed">
          <Icon name="sealed" size={16} />
          {time} {line.who} ha hecho una tirada oculta ({line.spec}
          {line.purpose ? `, ${line.purpose}` : ''}):{' '}
          {line.hidden === 'gm' ? 'solo la ve el máster.' : 'solo la ve quien la ha hecho.'}
        </li>
      ) : (
        <li class="chat-line chat-roll">
          <Icon name="d20" size={16} />
          {time} {line.who} tira {line.spec}
          {line.purpose ? ` (${line.purpose})` : ''}: <strong>{line.total}</strong>
          {line.success === null ? null : (
            <>
              {' '}
              <span class="roll-badge" data-ok={line.success ? 'true' : 'false'}>
                {line.success ? SUCCESS_LABEL : FAILURE_LABEL}
              </span>
            </>
          )}
          {line.revealedBy ? ` (el máster, ${line.revealedBy}, la ha revelado)` : ''}
          {line.private ? ' (solo la ves tú)' : ''}
        </li>
      );
  }
}
