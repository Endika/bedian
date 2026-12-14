import { useEffect, useRef, useState } from 'preact/hooks';
import { useLocation } from 'preact-iso';
import {
  type CampaignOption,
  campaignsToCarryTo,
  carryToTable,
  proposedBoardName,
} from '../../application/board/table/carryToTable';
import { campaignErrorMessage } from '../../application/campaign/messages';
import { withBase } from '../../application/navigation/paths';
import { browserStorage } from '../../application/shared/storage';
import { BOARD_NAME_MAX_LENGTH } from '../../domain/board/boardName';
import { Field } from '../auth/Field';
import { useServices } from '../services/ServicesProvider';

type Props = {
  mapId: string;
  mapName: string;
  /** The id of the button that opened the panel, which gets the focus back when it goes. */
  openerId: string;
  onClose(): void;
};

type Load =
  | { status: 'loading' }
  | { status: 'failed'; message: string }
  | { status: 'ready'; options: CampaignOption[] };

type FormProps = {
  id: string;
  mapId: string;
  mapName: string;
  options: CampaignOption[];
  onClose(): void;
};

function CarryForm({ id, mapId, mapName, options, onClose }: FormProps) {
  const { board } = useServices();
  const { route } = useLocation();
  const [campaignId, setCampaignId] = useState('');
  const [name, setName] = useState(() => proposedBoardName(mapName));
  const [fieldError, setFieldError] = useState<{ field: 'name' | 'campaign'; message: string }>();
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: Event) => {
    event.preventDefault();
    setFieldError(undefined);
    setProblem(null);
    setBusy(true);
    const result = await carryToTable(board, browserStorage(), {
      campaign: options.find((option) => option.id === campaignId),
      mapId,
      name,
    });
    setBusy(false);
    if (result.ok) route(withBase(result.path));
    else if (result.field) setFieldError({ field: result.field, message: result.message });
    else setProblem(result.message);
  };

  const campaignError = fieldError?.field === 'campaign' ? fieldError.message : undefined;
  return (
    <form class="carry-form" onSubmit={submit} noValidate>
      <div class="field-inline">
        <label for={`${id}-campaign`}>Campaña</label>
        <select
          id={`${id}-campaign`}
          class="control"
          value={campaignId}
          aria-invalid={campaignError ? 'true' : undefined}
          aria-describedby={campaignError ? `${id}-campaign-error` : undefined}
          onChange={(event) => setCampaignId(event.currentTarget.value)}
        >
          <option value="">Elige una campaña</option>
          {options.map((option) => (
            <option key={option.id} value={option.id}>
              {option.title}
            </option>
          ))}
        </select>
        {campaignError ? (
          <p id={`${id}-campaign-error`} class="field-error">
            {campaignError}
          </p>
        ) : null}
      </div>
      <Field
        id={`${id}-name`}
        label="Nombre del tablero"
        type="text"
        value={name}
        autocomplete="off"
        maxLength={BOARD_NAME_MAX_LENGTH}
        error={fieldError?.field === 'name' ? fieldError.message : undefined}
        onInput={setName}
      />
      {problem ? (
        <p class="form-error" role="alert">
          {problem}
        </p>
      ) : null}
      <div class="map-actions">
        <button type="submit" class="tool tool-primary" disabled={busy}>
          Llevar a la mesa
        </button>
        <button type="button" class="tool" onClick={onClose}>
          Cancelar
        </button>
      </div>
    </form>
  );
}

/** Takes a map of the library to the table of one of the campaigns the person runs, and opens that table. */
export function CarryToTable({ mapId, mapName, openerId, onClose }: Props) {
  const { campaigns } = useServices();
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [version, setVersion] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => heading.current?.focus(), []);
  useEffect(() => () => document.getElementById(openerId)?.focus(), [openerId]);

  useEffect(() => {
    let current = true;
    campaigns.listMine().then((result) => {
      if (!current) return;
      setLoad(
        result.ok
          ? { status: 'ready', options: campaignsToCarryTo(result.value) }
          : { status: 'failed', message: campaignErrorMessage(result.error) },
      );
    });
    return () => {
      current = false;
    };
  }, [campaigns, version]);

  const id = `carry-${mapId}`;
  return (
    <section
      class="carry-panel"
      aria-labelledby={`${id}-title`}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || event.defaultPrevented) return;
        event.preventDefault();
        onClose();
      }}
    >
      <h3 id={`${id}-title`} ref={heading} tabIndex={-1}>
        Llevar «{mapName}» a la mesa
      </h3>
      {load.status === 'loading' ? <p role="status">Buscando tus campañas…</p> : null}
      {load.status === 'failed' ? (
        <div role="alert">
          <p>{load.message}</p>
          <button type="button" class="tool" onClick={() => setVersion((count) => count + 1)}>
            Reintentar
          </button>
        </div>
      ) : null}
      {load.status === 'ready' && load.options.length === 0 ? (
        <p>
          No diriges ninguna campaña: <a href={withBase('/campanas')}>crea una campaña</a> y vuelve
          para llevar el mapa a su mesa.
        </p>
      ) : null}
      {load.status === 'ready' && load.options.length > 0 ? (
        <CarryForm
          id={id}
          mapId={mapId}
          mapName={mapName}
          options={load.options}
          onClose={onClose}
        />
      ) : (
        <button type="button" class="tool" onClick={onClose}>
          Cerrar
        </button>
      )}
    </section>
  );
}
