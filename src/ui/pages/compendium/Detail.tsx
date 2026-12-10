import type { ComponentChildren } from 'preact';
import { useEffect, useMemo } from 'preact/hooks';
import { pathFor } from '../../../application/compendium/categories';
import { nameOf } from '../../../application/compendium/format';
import { createSpellLinker } from '../../../application/compendium/spellLinks';
import { documentTitle } from '../../../application/navigation/paths';
import { useServices } from '../../services/ServicesProvider';
import { NotFound } from '../NotFound';
import { Breadcrumb, type Crumb, EntryLink } from './parts';
import type { Linker } from './RichText';
import { Loaded, useLoad } from './useLoad';

const focusElement = (element: HTMLElement | null) => element?.focus();

export function Sheet({
  title,
  subtitle,
  trail,
  children,
}: {
  title: string;
  subtitle?: string | undefined;
  trail: readonly Crumb[];
  children: ComponentChildren;
}) {
  useEffect(() => {
    document.title = documentTitle(`${title} · Compendio`, false);
  }, [title]);
  return (
    <>
      <Breadcrumb trail={[...trail, { label: title }]} />
      <article class="sheet panel">
        <header class="sheet-header">
          <h1 tabIndex={-1} ref={focusElement}>
            {title}
          </h1>
          {subtitle ? <p class="sheet-subtitle">{subtitle}</p> : null}
        </header>
        {children}
      </article>
    </>
  );
}

/** Loads the data a page needs and shows the entry with the id, or the page for what is not found. */
export function LoadedItem<D, I>({
  load,
  find,
  deps,
  children,
}: {
  load: () => Promise<D>;
  find: (data: D) => I | null | undefined;
  deps: readonly unknown[];
  children: (item: I, data: D) => ComponentChildren;
}) {
  return (
    <Loaded load={load} deps={deps}>
      {(data) => {
        const item = find(data);
        return item ? children(item, data) : <NotFound />;
      }}
    </Loaded>
  );
}

export function useSpellLinker(): Linker | undefined {
  const { compendium } = useServices();
  const { state } = useLoad(() => compendium.spells(), [compendium]);
  return useMemo(
    () => (state.status === 'ready' ? createSpellLinker(state.data.spells) : undefined),
    [state],
  );
}

/** Links to the spells with those ids, once the spells have loaded. */
export function SpellRefs({ ids }: { ids: readonly string[] }) {
  const { compendium } = useServices();
  const { state } = useLoad(() => compendium.spells(), [compendium]);
  if (state.status !== 'ready') return <span>…</span>;
  return (
    <>
      {ids.map((id, index) => (
        <span key={id}>
          {index > 0 ? ', ' : ''}
          <EntryLink path={pathFor('spells', id)}>{nameOf(state.data.spells, id)}</EntryLink>
        </span>
      ))}
    </>
  );
}
