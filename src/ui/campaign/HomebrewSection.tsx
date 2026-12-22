import { useRef, useState } from 'preact/hooks';
import { homebrewErrorMessage } from '../../application/campaign/homebrewMessages';
import {
  type HomebrewReview,
  loadHomebrewReview,
  type ReviewedItem,
} from '../../application/campaign/homebrewReview';
import { type HomebrewCard, plainOf } from '../../application/character/sheet/homebrew';
import type { HomebrewVerdict } from '../../domain/mechanics/homebrewAtTable';
import { HomebrewImage } from '../pages/characters/sheet/HomebrewImage';
import { useLoad } from '../pages/compendium/useLoad';
import { useServices } from '../services/ServicesProvider';
import '../pages/characters/sheet/sheet.css';
import './seats.css';

const HEADING_ID = 'homebrew-heading';
const LOAD_ERROR = 'No he podido abrir las creaciones de los personajes.';

const keyOf = ({ characterId, card }: ReviewedItem) => `${characterId}:${card.id}`;

function standingOf(card: HomebrewCard, verdict: HomebrewVerdict | null): string {
  switch (verdict) {
    case 'accepted':
      return 'La has aceptado: cuenta con todo lo que hace.';
    case 'plain':
      return `La has dejado como ${plainOf(card)}.`;
    case null:
      return `Hasta que decidas, en esta mesa cuenta como ${plainOf(card)}.`;
  }
}

const doneText = (card: HomebrewCard, verdict: HomebrewVerdict): string =>
  verdict === 'accepted'
    ? `${card.name} ya cuenta en esta mesa.`
    : `${card.name} es ${plainOf(card)} en esta mesa.`;

function Item({
  item,
  verdict,
  busy,
  onRule,
}: {
  item: ReviewedItem;
  verdict: HomebrewVerdict | null;
  busy: boolean;
  onRule: (verdict: HomebrewVerdict) => void;
}) {
  const { card, characterName, reason } = item;
  return (
    <li class="seat-item">
      <HomebrewImage {...card} />
      <h3>{card.name}</h3>
      <p class="seat-character">
        {card.baseName} de {characterName}
      </p>
      {card.casting === null ? null : <p>{card.casting}</p>}
      <ul class="sheet-homebrew-effects">
        {card.effects.map((effect) => (
          <li key={effect}>{effect}</li>
        ))}
      </ul>
      {card.cost === '' ? null : <p>A cambio: {card.cost}</p>}
      {card.uses === null ? null : <p>{card.uses}</p>}
      <dl class="sheet-homebrew-story">
        {card.story.map(({ label, text }) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{text}</dd>
          </div>
        ))}
      </dl>
      <p>
        {reason} {standingOf(card, verdict)}
      </p>
      <div class="seat-actions">
        {verdict === 'accepted' ? null : (
          <button
            type="button"
            class="button"
            disabled={busy}
            aria-label={`Aceptar ${card.name} de ${characterName}`}
            onClick={() => onRule('accepted')}
          >
            Aceptar
          </button>
        )}
        {verdict === 'plain' ? null : (
          <button
            type="button"
            class="button button-quiet"
            disabled={busy}
            aria-label={`Dejar como normal ${card.name} de ${characterName}`}
            onClick={() => onRule('plain')}
          >
            Dejar como normal
          </button>
        )}
      </div>
    </li>
  );
}

function Review({ campaignId, review }: { campaignId: string; review: HomebrewReview }) {
  const { homebrew } = useServices();
  const [decided, setDecided] = useState<Readonly<Record<string, HomebrewVerdict>>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ role: 'status' | 'alert'; text: string } | null>(null);
  const notice = useRef<HTMLParagraphElement>(null);

  const rule = async (item: ReviewedItem, verdict: HomebrewVerdict) => {
    setBusy(true);
    const { characterId, content, card } = item;
    const ruled = await homebrew.rule(campaignId, {
      characterId,
      itemId: card.id,
      content,
      verdict,
    });
    setBusy(false);
    if (ruled.ok) setDecided((before) => ({ ...before, [keyOf(item)]: verdict }));
    setMessage(
      ruled.ok
        ? { role: 'status', text: doneText(card, verdict) }
        : { role: 'alert', text: homebrewErrorMessage(ruled.error) },
    );
    notice.current?.focus();
  };

  return (
    <section class="section" aria-labelledby={HEADING_ID}>
      <h2 id={HEADING_ID}>Creaciones por revisar</h2>
      <p>
        Los personajes traen cosas creadas a medida. Tú decides si estas valen en tu mesa; las demás
        caben en las reglas y ya cuentan.
      </p>
      <p class="form-note" role={message?.role ?? 'status'} tabIndex={-1} ref={notice}>
        {message?.text}
      </p>
      {review.unread.map((name) => (
        <p key={name} class="form-note">
          No he podido leer la ficha de {name}: si trae creaciones, no están aquí.
        </p>
      ))}
      <ul class="seat-list">
        {review.items.map((item) => (
          <Item
            key={keyOf(item)}
            item={item}
            verdict={decided[keyOf(item)] ?? item.verdict}
            busy={busy}
            onRule={(verdict) => rule(item, verdict)}
          />
        ))}
      </ul>
    </section>
  );
}

/** The homebrew items of the characters that wait for the game master, and what was decided on them; nothing when there are none. */
export function HomebrewSection({
  campaignId,
  changed,
}: {
  campaignId: string;
  /** Changes when the seats do, and with them who plays. */
  changed: number;
}) {
  const services = useServices();
  const { state, retry } = useLoad(
    () => loadHomebrewReview(services, campaignId),
    [services, campaignId, changed],
  );
  if (state.status === 'loading') return null;
  if (state.status === 'failed') {
    return (
      <div class="panel" role="alert">
        <p>{LOAD_ERROR}</p>
        <button type="button" class="button" onClick={retry}>
          Reintentar con las creaciones
        </button>
      </div>
    );
  }
  const { items, unread } = state.data;
  if (items.length === 0 && unread.length === 0) return null;
  return <Review campaignId={campaignId} review={state.data} />;
}
