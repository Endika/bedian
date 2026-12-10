import type { ComponentChildren } from 'preact';
import { compendiumPath } from '../../../application/compendium/categories';
import { withBase } from '../../../application/navigation/paths';
import '../../catalog/catalog.css';
import './compendium.css';

const focusElement = (element: HTMLElement | null) => element?.focus();

export function PageTitle({ title, lead }: { title: string; lead: string }) {
  return (
    <header class="page-header">
      <h1 tabIndex={-1} ref={focusElement}>
        {title}
      </h1>
      <p class="page-lead">{lead}</p>
    </header>
  );
}

export type Crumb = { readonly label: string; readonly path?: string };

export function Breadcrumb({ trail }: { trail: readonly Crumb[] }) {
  return (
    <nav class="breadcrumb" aria-label="Ruta">
      <ol>
        {[{ label: 'Compendio', path: compendiumPath() }, ...trail].map((crumb) => (
          <li key={crumb.label}>
            {crumb.path ? (
              <a href={withBase(crumb.path)}>{crumb.label}</a>
            ) : (
              <span aria-current="page">{crumb.label}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** Label and value pairs; a null value leaves the pair out. */
export function Facts({
  facts,
}: {
  facts: readonly (readonly [string, ComponentChildren | null])[];
}) {
  return (
    <dl class="facts">
      {facts.map(([label, value]) =>
        value === null ? null : (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ),
      )}
    </dl>
  );
}

export function EntryLink({ path, children }: { path: string; children: ComponentChildren }) {
  return <a href={withBase(path)}>{children}</a>;
}
