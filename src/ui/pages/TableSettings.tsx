import { useEffect, useState } from 'preact/hooks';
import { useRoute } from 'preact-iso';
import { UNCONFIGURED_MESSAGE } from '../../application/auth/messages';
import { campaignErrorMessage, campaignLoadMessage } from '../../application/campaign/messages';
import { withBase } from '../../application/navigation/paths';
import { withBarColor } from '../../domain/campaign/barColors';
import { DISTANCE_UNITS, type DistanceUnit } from '../../domain/campaign/distanceUnit';
import { REPLY_LENGTHS, type ReplyLength } from '../../domain/campaign/replyLength';
import {
  GM_MODES,
  type GmMode,
  PLAY_MODES,
  type PlayMode,
  type TableSettings as Settings,
} from '../../domain/campaign/tableSettings';
import { focusField } from '../auth/focusField';
import { useSessionState } from '../auth/SessionProvider';
import { LimitList } from '../campaign/LimitList';
import { cleanSettings, pickTableSettings, sameSettings } from '../campaign/settingsDraft';
import { useSandbox } from '../campaign/useSandbox';
import { PageHeader } from '../layout/PageHeader';
import { useServices } from '../services/ServicesProvider';
import '../auth/forms.css';
import '../campaign/settings.css';

const TITLE = 'Ajustes de la mesa';
const LEAD =
  'Cómo se juega en esta mesa y qué temas no queréis ver. Lo decide el máster, mejor después de hablarlo con todo el grupo. La IA lo tiene en cuenta en cada escena, y se puede cambiar cuando haga falta.';
const ROMANCE_HINT =
  'Si lo marcas, puede surgir el amor o el coqueteo entre personajes, también con los compañeros IA. Si no, el máster y los compañeros lo esquivan.';
const BAR_COLORS_HINT =
  'Cada ficha puede llevar hasta tres barras además de los puntos de golpe, y cada persona las usa para lo que quiera: fuerza, magia, energía… Aquí eliges el color de la primera, la segunda y la tercera en esta mesa.';
const BAR_NAMES = ['Primera barra', 'Segunda barra', 'Tercera barra'] as const;
const SAVED_MESSAGE = 'Ajustes guardados.';
const PLAYER_NOTE = 'Solo el máster de la mesa puede cambiar estos ajustes.';

const PLAY_MODE_TEXT: Record<PlayMode, { label: string; line: string }> = {
  facil: {
    label: 'Fácil',
    line: 'Nadie muere. Mandan la historia, los enigmas y vencer al jefe final. El máster cuida del grupo: reconduce los desastres, da segundas oportunidades y pistas de sobra. Los compañeros colaboran aunque su carácter tire a otra cosa.',
  },
  normal: {
    label: 'Normal',
    line: 'Se puede morir, pero el máster avisa antes de lo mortal y nunca castiga un solo error con la muerte. Da las pistas justas. Los compañeros son fieles a su carácter, aunque en lo importante suelen seguir el plan del grupo.',
  },
  heroe: {
    label: 'Héroe',
    line: 'Nadie se sale de su papel: quien es caótico lo es aunque hunda al grupo. El máster no os protege: mandan las decisiones y las reglas, y da pocas pistas. Si todo el grupo muere, la campaña termina.',
  },
};

const GM_MODE_TEXT: Record<GmMode, { label: string; line: string }> = {
  ia: {
    label: 'IA',
    line: 'La IA hace de máster: narra, da voz a los personajes y decide qué pasa según las reglas.',
  },
  copiloto: {
    label: 'Copiloto',
    line: 'La IA propone y una persona decide: aprueba, corrige o descarta cada propuesta antes de que la vea la mesa.',
  },
  humano: {
    label: 'Una persona',
    line: 'Una persona de la mesa hace de máster y la IA no narra.',
  },
};

const DISTANCE_UNIT_TEXT: Record<DistanceUnit, { label: string; line: string }> = {
  m: {
    label: 'Metros (1,5 m por casilla)',
    line: 'Lo que se mide en la mesa, como el movimiento o las luces, se muestra y se escribe en metros, y el máster de la IA narra así las distancias. Las reglas siguen contando en pies por debajo.',
  },
  ft: {
    label: 'Pies (5 pies por casilla)',
    line: 'Lo que se mide en la mesa, como el movimiento o las luces, se muestra y se escribe en pies, y el máster de la IA narra así las distancias.',
  },
};

const REPLY_LENGTH_TEXT: Record<ReplyLength, { label: string; line: string }> = {
  breve: {
    label: 'Breve (recomendado)',
    line: 'Unas pocas frases cada vez: ágil y fácil de seguir en el chat.',
  },
  normal: {
    label: 'Normal',
    line: 'Una escena algo más descrita, con respuestas de una longitud media.',
  },
  detallado: {
    label: 'Detallado',
    line: 'Descripciones más ricas, sin pasar nunca de dos párrafos cortos.',
  },
};

type Choice<T extends string> = {
  name: string;
  legend: string;
  hint?: string;
  value: T;
  options: readonly T[];
  text: Record<T, { label: string; line: string }>;
  onChange(value: T): void;
};

function Choices<T extends string>({
  name,
  legend,
  hint,
  value,
  options,
  text,
  onChange,
}: Choice<T>) {
  return (
    <fieldset class="settings-group">
      <legend>{legend}</legend>
      {hint && <p class="form-note">{hint}</p>}
      {options.map((option) => (
        <div class="settings-choice" key={option}>
          <input
            id={`${name}-${option}`}
            type="radio"
            name={name}
            value={option}
            checked={value === option}
            aria-describedby={`${name}-${option}-line`}
            onChange={() => onChange(option)}
          />
          <label for={`${name}-${option}`}>{text[option].label}</label>
          <small id={`${name}-${option}-line`}>{text[option].line}</small>
        </div>
      ))}
    </fieldset>
  );
}

function Editor({ campaignId }: { campaignId: string }) {
  const { campaigns } = useServices();
  const [saved, setSaved] = useState<Settings | null>(null);
  const [draft, setDraft] = useState<Settings | null>(null);
  const [isGm, setIsGm] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    campaigns.getSettings(campaignId).then((result) => {
      if (cancelled) return;
      if (result.ok) {
        const settings = pickTableSettings(result.value);
        setSaved(settings);
        setDraft(settings);
        setIsGm(result.value.role === 'gm');
      } else setLoadError(campaignLoadMessage(result.error));
    });
    return () => {
      cancelled = true;
    };
  }, [campaigns, campaignId]);

  useEffect(() => {
    if (saveError) focusField('settings-error');
  }, [saveError]);

  if (loadError) {
    return (
      <p class="panel" role="alert">
        {loadError}
      </p>
    );
  }

  if (!draft || !saved) {
    return (
      <p class="panel" role="status">
        Abriendo los ajustes…
      </p>
    );
  }

  const change = (next: Partial<Settings>) => {
    setDone(false);
    setDraft({ ...draft, ...next });
  };

  const save = async (event: Event) => {
    event.preventDefault();
    if (saving) return;
    setDone(false);
    setSaveError(null);
    setSaving(true);
    const result = await campaigns.setTableSettings(campaignId, cleanSettings(draft));
    setSaving(false);
    if (result.ok) {
      const settings = pickTableSettings(result.value);
      setSaved(settings);
      setDraft(settings);
      setDone(true);
    } else setSaveError(campaignErrorMessage(result.error));
  };

  return (
    <form class="form" noValidate onSubmit={save}>
      {isGm ? null : (
        <p class="form-note" role="note">
          {PLAYER_NOTE}
        </p>
      )}
      <fieldset class="section settings-all" disabled={!isGm}>
        <Choices
          name="play-mode"
          legend="Modo de juego"
          value={draft.playMode}
          options={PLAY_MODES}
          text={PLAY_MODE_TEXT}
          onChange={(playMode) => change({ playMode })}
        />
        <Choices
          name="gm-mode"
          legend="Quién dirige"
          value={draft.gmMode}
          options={GM_MODES}
          text={GM_MODE_TEXT}
          onChange={(gmMode) => change({ gmMode })}
        />
        <Choices
          name="distance-unit"
          legend="Distancias"
          value={draft.distanceUnit}
          options={DISTANCE_UNITS}
          text={DISTANCE_UNIT_TEXT}
          onChange={(distanceUnit) => change({ distanceUnit })}
        />
        <Choices
          name="reply-length"
          legend="Largo de las respuestas de la IA"
          hint="Cuánto escriben el máster y los compañeros IA cada vez que les toca."
          value={draft.replyLength}
          options={REPLY_LENGTHS}
          text={REPLY_LENGTH_TEXT}
          onChange={(replyLength) => change({ replyLength })}
        />
        <fieldset class="settings-group">
          <legend>Colores de las barras</legend>
          <p id="bar-colors-hint" class="form-note">
            {BAR_COLORS_HINT}
          </p>
          {draft.barColors.map((color, place) => (
            <label class="settings-color" key={BAR_NAMES[place]}>
              <input
                type="color"
                aria-describedby="bar-colors-hint"
                value={color}
                onInput={(event) =>
                  change({
                    barColors: withBarColor(draft.barColors, place, event.currentTarget.value),
                  })
                }
              />{' '}
              {BAR_NAMES[place]}
            </label>
          ))}
        </fieldset>
        <LimitList
          field="lines"
          legend="Líneas"
          hint="Lo que no queréis que aparezca nunca, ni de pasada: el máster y los compañeros lo esquivan siempre. Apunta aquí lo que a alguien de la mesa le haga pasarlo mal de verdad, en dos o tres palabras. Por ejemplo: arañas, maltrato animal."
          items={draft.lines}
          readOnly={!isGm}
          onChange={(lines) => change({ lines })}
        />
        <LimitList
          field="veils"
          legend="Velos"
          hint="Lo que puede pasar en la historia, pero sin verse: ocurre fuera de escena y se cuenta en una frase. Sirve para lo que tiene sentido en la trama, pero no apetece vivir en detalle. Por ejemplo, con «tortura» de velo, el máster dirá «le sacaron la información por la fuerza» y seguirá adelante."
          items={draft.veils}
          readOnly={!isGm}
          onChange={(veils) => change({ veils })}
        />
        <fieldset class="settings-group">
          <legend>Romance</legend>
          <p id="romance-hint" class="form-note">
            {ROMANCE_HINT}
          </p>
          <label>
            <input
              type="checkbox"
              aria-describedby="romance-hint"
              checked={draft.romance}
              onChange={(event) => change({ romance: event.currentTarget.checked })}
            />{' '}
            Puede haber romance entre personajes
          </label>
        </fieldset>
      </fieldset>
      {isGm ? (
        <div class="settings-actions">
          <div role="status">{done ? <p class="form-status">{SAVED_MESSAGE}</p> : null}</div>
          <div role="alert">
            {saveError ? (
              <p id="settings-error" class="form-error" tabIndex={-1}>
                {saveError}
              </p>
            ) : null}
          </div>
          <button class="button" type="submit" disabled={saving || sameSettings(draft, saved)}>
            Guardar
          </button>
        </div>
      ) : null}
    </form>
  );
}

/** The settings of the campaign in the route, or of the test table when the route names none. */
export function TableSettings() {
  const { id } = useRoute().params as { id?: string };
  const { features } = useServices();
  const { session, ready } = useSessionState();

  if (!features.accounts) {
    return (
      <>
        <PageHeader title={TITLE} />
        <p class="panel" role="status">
          {UNCONFIGURED_MESSAGE}
        </p>
      </>
    );
  }

  if (!ready) return <PageHeader title={TITLE} />;

  if (!session) {
    return (
      <>
        <PageHeader title={TITLE} />
        <p class="panel">
          La puerta está cerrada: <a href={withBase('/entrar')}>entra primero</a> para ajustar la
          mesa.
        </p>
      </>
    );
  }

  return (
    <div class="page-narrow">
      <PageHeader title={TITLE} lead={LEAD} />
      {id === undefined ? (
        <>
          <p>
            <a href={withBase('/mesa')}>Volver a la mesa</a>
          </p>
          <SandboxGate />
        </>
      ) : (
        <>
          <p>
            <a href={withBase(`/campanas/${id}`)}>Volver a la campaña</a>
          </p>
          <Editor campaignId={id} />
        </>
      )}
    </div>
  );
}

function SandboxGate() {
  const { campaignId, error } = useSandbox();
  if (error) {
    return (
      <p class="panel" role="alert">
        {error}
      </p>
    );
  }
  if (!campaignId) {
    return (
      <p class="panel" role="status">
        Preparando la mesa…
      </p>
    );
  }
  return <Editor campaignId={campaignId} />;
}
