import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { LOAD_ERROR } from '../../../application/compendium/messages';

type Load<T> =
  | { readonly status: 'loading' }
  | { readonly status: 'failed' }
  | { readonly status: 'ready'; readonly data: T };

const LOADING: Load<never> = { status: 'loading' };

/** Runs `load` again whenever `deps` change, ignoring an answer that arrives after they did. */
export function useLoad<T>(
  load: () => Promise<T>,
  deps: readonly unknown[],
): { state: Load<T>; retry: () => void } {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<Load<T>>(LOADING);
  useEffect(() => {
    let current = true;
    setState(LOADING);
    load().then(
      (data) => {
        if (current) setState({ status: 'ready', data });
      },
      () => {
        if (current) setState({ status: 'failed' });
      },
    );
    return () => {
      current = false;
    };
  }, [...deps, attempt]);
  return { state, retry: () => setAttempt((count) => count + 1) };
}

export function Loaded<T>({
  load,
  deps,
  children,
}: {
  load: () => Promise<T>;
  deps: readonly unknown[];
  children: (data: T) => ComponentChildren;
}) {
  const { state, retry } = useLoad(load, deps);
  if (state.status === 'ready') return <>{children(state.data)}</>;
  if (state.status === 'failed')
    return (
      <div class="compendium-notice" role="alert">
        <p>{LOAD_ERROR}</p>
        <button type="button" class="cta" onClick={retry}>
          Reintentar
        </button>
      </div>
    );
  return (
    <p class="compendium-notice" role="status">
      Desplegando el pergamino…
    </p>
  );
}
