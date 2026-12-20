import { useEffect, useRef, useState } from 'preact/hooks';
import { CUES, type CueId } from '../../application/effects/SoundPlayer';
import { playAll } from '../../application/effects/soundCues';
import { useServices } from '../services/ServicesProvider';
import { useEffectSettings } from './useEffectSettings';
import './soundSettings.css';

const PANEL_ID = 'sound-panel';

const CUE_LABELS: Record<CueId, string> = {
  bow: 'Arco',
  whistle: 'Arma arrojada',
  magic: 'Magia',
  blade: 'Filo',
  blow: 'Golpe',
  miss: 'Fallo',
  crit: 'Crítico',
  fumble: 'Pifia',
  fire: 'Fuego',
  shield: 'Escudo',
  heal: 'Curación',
  fall: 'Caída',
};

const percent = (volume: number): number => Math.round(volume * 100);

function Speaker({ muted }: { muted: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d="M4 9v6h4l5 4V5L8 9z" />
      {muted ? (
        <path d="M17 9l5 6M22 9l-5 6" />
      ) : (
        <path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" />
      )}
    </svg>
  );
}

/**
 * The volume, the silence and the calm version of the effects of a fight, and a way to hear each sound. It is
 * a panel beside its button, not a dialog: it takes the focus when it opens and gives it back with Escape or
 * its own button, and everything in it works with the keyboard and says its state in words.
 */
export function SoundSettings() {
  const { sound } = useServices();
  const { settings, change } = useEffectSettings();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const first = useRef<HTMLInputElement>(null);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) first.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);

  const close = () => {
    setOpen(false);
    button.current?.focus();
  };

  const state = settings.muted ? 'silenciado' : `${percent(settings.volume)} %`;

  const hear = async (cue: CueId) => {
    await sound.unlock();
    playAll(sound, [{ cue, gain: settings.volume, at: 0 }]);
  };

  return (
    <div class="sound-settings" ref={root}>
      <button
        ref={button}
        type="button"
        class="button button-quiet sound-button"
        aria-expanded={open}
        aria-controls={PANEL_ID}
        onClick={() => setOpen(!open)}
      >
        <Speaker muted={settings.muted} />
        Sonido: {state}
      </button>
      {open ? (
        <section
          id={PANEL_ID}
          class="sound-panel"
          aria-label="Sonido de los combates"
          onKeyDown={(event) => {
            if (event.key !== 'Escape') return;
            event.preventDefault();
            close();
          }}
        >
          <label class="sound-row">
            <input
              ref={first}
              type="checkbox"
              checked={settings.muted}
              onChange={(event) => change({ muted: event.currentTarget.checked })}
            />
            Silenciar
          </label>
          <div class="sound-volume">
            <label for="sound-volume" class="sound-volume-label">
              <span>Volumen</span>
              <span>{percent(settings.volume)} %</span>
            </label>
            <input
              id="sound-volume"
              type="range"
              min="0"
              max="100"
              step="5"
              value={percent(settings.volume)}
              aria-valuetext={`${percent(settings.volume)} %`}
              onInput={(event) => change({ volume: Number(event.currentTarget.value) / 100 })}
            />
          </div>
          <label class="sound-row">
            <input
              type="checkbox"
              checked={settings.calm}
              aria-describedby="sound-calm-hint"
              onChange={(event) => change({ calm: event.currentTarget.checked })}
            />
            Efectos tranquilos
          </label>
          <p id="sound-calm-hint" class="sound-hint">
            Los combates se ven quietos y sin destellos, con la misma información. Ya es así si tu
            dispositivo pide menos movimiento.
          </p>
          <fieldset class="sound-group">
            <legend class="sound-title">Probar</legend>
            <div class="sound-try">
              {CUES.map((cue) => (
                <button
                  key={cue}
                  type="button"
                  class="button button-quiet"
                  disabled={settings.muted}
                  onClick={() => hear(cue)}
                >
                  {CUE_LABELS[cue]}
                </button>
              ))}
            </div>
            {settings.muted ? <p class="sound-hint">Quita el silencio para oírlos.</p> : null}
          </fieldset>
          <button type="button" class="button" onClick={close}>
            Listo
          </button>
        </section>
      ) : null}
    </div>
  );
}
