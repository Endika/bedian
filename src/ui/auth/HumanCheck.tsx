import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { HUMAN_CHECK_FAILED_MESSAGE } from '../../application/auth/messages';
import { loadTurnstile, turnstileSiteKey } from './turnstile';

export type HumanCheck = {
  /** Whether the check is active; without a site key nothing is shown or sent. */
  enabled: boolean;
  token: string | undefined;
  /** Tokens are single-use: ask for a new one after every attempt. */
  reset(): void;
  widget: preact.JSX.Element | null;
};

export function useHumanCheck(): HumanCheck {
  const siteKey = turnstileSiteKey();
  const container = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | undefined>(undefined);
  const [token, setToken] = useState<string | undefined>(undefined);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!siteKey) return;
    let cancelled = false;
    let id: string | undefined;
    loadTurnstile()
      .then((turnstile) => {
        if (cancelled || !container.current) return;
        id = turnstile.render(container.current, {
          sitekey: siteKey,
          callback: (value) => {
            setToken(value);
            setFailed(false);
          },
          'expired-callback': () => setToken(undefined),
          'error-callback': () => {
            setToken(undefined);
            setFailed(true);
          },
        });
        widgetId.current = id;
      })
      .catch(() => setFailed(true));
    return () => {
      cancelled = true;
      if (id) window.turnstile?.remove(id);
    };
  }, [siteKey]);

  const reset = useCallback(() => {
    setToken(undefined);
    if (widgetId.current) window.turnstile?.reset(widgetId.current);
  }, []);

  const widget = siteKey ? (
    <div class="human-check">
      <div ref={container} />
      {failed ? <p class="form-error">{HUMAN_CHECK_FAILED_MESSAGE}</p> : null}
    </div>
  ) : null;

  return { enabled: Boolean(siteKey), token, reset, widget };
}
