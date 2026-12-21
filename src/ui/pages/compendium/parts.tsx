import type { ComponentChildren } from 'preact';
import { creatureImageUrl } from '../../../application/assets/creatureImage';
import { equipmentImageUrl } from '../../../application/assets/equipmentImage';
import { spellImageUrl } from '../../../application/assets/spellImage';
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

function Illustration({ url, large }: { url: string | null; large?: boolean | undefined }) {
  return url === null ? null : (
    <img
      class={large ? 'item-image item-image-large' : 'item-image'}
      src={url}
      alt=""
      aria-hidden="true"
      loading="lazy"
      decoding="async"
      width={large ? 192 : 40}
      height={large ? 192 : 40}
    />
  );
}

/** The illustration of a piece of equipment, nothing at all when it has none. The name is always next to it, so it says nothing of its own. */
export function EquipmentImage({ itemId, large }: { itemId: string; large?: boolean }) {
  return <Illustration url={equipmentImageUrl(itemId)} large={large} />;
}

/** The illustration of a spell, nothing at all when it has none. */
export function SpellImage({ spellId, large }: { spellId: string; large?: boolean }) {
  return <Illustration url={spellImageUrl(spellId)} large={large} />;
}

/** The illustration of a monster, nothing at all when it has none. */
export function CreatureImage({ monsterId, large }: { monsterId: string; large?: boolean }) {
  return <Illustration url={creatureImageUrl(monsterId)} large={large} />;
}

export function EntryLink({ path, children }: { path: string; children: ComponentChildren }) {
  return <a href={withBase(path)}>{children}</a>;
}
