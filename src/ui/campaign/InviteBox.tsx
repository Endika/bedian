import { useEffect, useRef, useState } from 'preact/hooks';
import { INVITE_DAYS } from '../../application/campaign/CampaignSeats';
import { inviteMailto } from '../../application/campaign/invite';

const COPIED = 'Enlace copiado.';
const SELECTED =
  'No he podido copiarlo yo solo: el enlace está seleccionado, cópialo con Ctrl+C o con el menú del móvil.';
const NOT_SHARED = 'No se ha podido compartir: copia el enlace y envíalo tú.';

/** The link of one invitation, with the ways to pass it on. The link works once and expires, so it is shown, never stored. */
export function InviteBox({
  seatLabel,
  campaignTitle,
  url,
}: {
  readonly seatLabel: string;
  readonly campaignTitle: string;
  readonly url: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [note, setNote] = useState('');
  const field = () => input.current as HTMLInputElement;

  useEffect(() => {
    field().focus();
    field().select();
  }, [url]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setNote(COPIED);
    } catch {
      field().focus();
      field().select();
      setNote(SELECTED);
    }
  };

  const share = async () => {
    try {
      await navigator.share({ title: `Invitación a ${campaignTitle}`, url });
    } catch (error) {
      if ((error as { name?: unknown }).name !== 'AbortError') setNote(NOT_SHARED);
    }
  };

  const id = `invite-${seatLabel.replace(/\s+/g, '-').toLowerCase()}`;
  return (
    <fieldset class="invite-box">
      <legend class="visually-hidden">Invitación para {seatLabel}</legend>
      <div class="field">
        <label for={id}>Enlace de invitación</label>
        <input
          id={id}
          ref={input}
          type="text"
          readOnly
          value={url}
          onFocus={() => field().select()}
        />
      </div>
      <div class="invite-actions">
        <button type="button" class="button" onClick={copy}>
          Copiar enlace
        </button>
        {typeof navigator.share === 'function' ? (
          <button type="button" class="button button-quiet" onClick={share}>
            Compartir…
          </button>
        ) : null}
        <a class="button button-quiet" href={inviteMailto(campaignTitle, url)}>
          Enviar por email
        </a>
      </div>
      <p class="form-note">
        El enlace funciona una sola vez y caduca en {INVITE_DAYS} días. Quien lo tenga puede
        sentarse en esta plaza, así que envíalo solo a quien quieras en tu mesa.
      </p>
      <div role="status">{note ? <p class="form-status">{note}</p> : null}</div>
    </fieldset>
  );
}
