import type { Ref } from 'preact';

/** `focusRef` makes the title something the page can move focus to, after an action that changes what is on it. */
export function PageHeader({
  title,
  lead,
  focusRef,
}: {
  title: string;
  lead?: string;
  focusRef?: Ref<HTMLHeadingElement>;
}) {
  return (
    <header class="page-header">
      {focusRef === undefined ? (
        <h1>{title}</h1>
      ) : (
        <h1 tabIndex={-1} ref={focusRef}>
          {title}
        </h1>
      )}
      {lead ? <p class="page-lead">{lead}</p> : null}
    </header>
  );
}
