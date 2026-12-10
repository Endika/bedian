export function PageHeader({ title, lead }: { title: string; lead?: string }) {
  return (
    <header class="page-header">
      <h1>{title}</h1>
      {lead ? <p class="page-lead">{lead}</p> : null}
    </header>
  );
}
