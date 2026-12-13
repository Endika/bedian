import { useCallback, useEffect, useState } from 'preact/hooks';
import type { BridgeCall, BridgeCallsClient } from '../../infrastructure/ai/bridgeCalls';
import { PageHeader } from '../layout/PageHeader';
import './aiDevPanel.css';

const MICRO_PER_USD = 1_000_000;

export const formatUsd = (microusd: number | null): string =>
  microusd === null ? '—' : `US$ ${(microusd / MICRO_PER_USD).toFixed(4)}`;

export const formatDuration = (ms: number): string =>
  ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`;

export const exportName = (now: Date): string =>
  `ia-llamadas-${now.toISOString().replaceAll(/[:.]/g, '-')}.json`;

function download(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

function CallItem({ call }: { call: BridgeCall }) {
  const { usage, estimate, result } = call;
  return (
    <li class="ai-dev-call">
      <details>
        <summary>
          <span class="ai-dev-when">{new Date(call.at).toLocaleTimeString('es-ES')}</span>
          <strong>{call.model}</strong>
          <span>{formatDuration(call.durationMs)}</span>
          {result.ok ? null : <span class="ai-dev-error">Error: {result.error}</span>}
        </summary>
        <dl class="ai-dev-facts">
          <dt>Tokens</dt>
          <dd>
            {usage === null
              ? 'sin datos'
              : `entrada ${usage.inputTokens} · salida ${usage.outputTokens}`}
          </dd>
          <dt>Caché</dt>
          <dd>
            {usage === null
              ? 'sin datos'
              : `leída ${usage.cacheReadTokens} · escrita ${usage.cacheWriteTokens}`}
          </dd>
          <dt>Coste estimado en Bedrock</dt>
          <dd>
            Sonnet 4.6: {formatUsd(estimate.sonnet)} · Haiku 4.5: {formatUsd(estimate.haiku)}
          </dd>
        </dl>
        <h3>Petición</h3>
        <p>
          Herramientas:{' '}
          {call.request.tools.length === 0 ? 'ninguna' : call.request.tools.join(', ')}
        </p>
        {call.request.context.map((block, index) => (
          <section key={index} class="ai-dev-block">
            <h4>
              {block.kind} · {block.cacheable ? 'cacheable' : 'no cacheable'}
            </h4>
            <pre>{block.content}</pre>
          </section>
        ))}
        <h3>Respuesta en bruto</h3>
        <pre>{call.raw ?? '(nada)'}</pre>
        <h3>Respuesta estructurada</h3>
        <pre>{JSON.stringify(result, null, 2)}</pre>
      </details>
    </li>
  );
}

/** Development only: the model calls the local bridge made, to look at what was asked and what it cost. */
export function AiDevPanel({ client }: { client: BridgeCallsClient }) {
  const [calls, setCalls] = useState<BridgeCall[]>([]);
  const [failed, setFailed] = useState(false);

  const refresh = useCallback(async () => {
    try {
      setCalls(await client.list());
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [client]);

  const clear = async () => {
    try {
      await client.clear();
      setCalls([]);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  };

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return (
    <div class="ai-dev">
      <PageHeader
        title="Llamadas a la IA"
        lead="Solo en desarrollo: lo que el puente local pidió al modelo y lo que habría costado en Bedrock."
      />
      <div class="ai-dev-actions">
        <button class="button" type="button" onClick={refresh}>
          Actualizar
        </button>
        <button
          class="button button-quiet"
          type="button"
          disabled={calls.length === 0}
          onClick={() => download(exportName(new Date()), JSON.stringify(calls, null, 2))}
        >
          Exportar
        </button>
        <button class="button button-quiet" type="button" onClick={clear}>
          Vaciar
        </button>
      </div>
      {failed ? (
        <p role="alert">No se pudo leer el puente. ¿Está en marcha, con VITE_GM=bridge?</p>
      ) : null}
      {calls.length === 0 && !failed ? <p>Todavía no hay llamadas.</p> : null}
      <ol class="ai-dev-list" aria-label="Llamadas, de la más reciente a la más antigua">
        {calls.map((call) => (
          <CallItem key={call.id} call={call} />
        ))}
      </ol>
    </div>
  );
}
