type Reply = { data: unknown; error: { code?: string } | null };

/** What a database answers to `select(columns)`: each row with the named columns and no other. */
export function projectColumns(reply: Reply, steps: readonly unknown[][]): Reply {
  const select = steps.find(([method]) => method === 'select');
  if (!select || !Array.isArray(reply.data)) return reply;
  const columns = String(select[1])
    .split(',')
    .map((column) => column.trim());
  return {
    ...reply,
    data: reply.data.map((row: Record<string, unknown>) =>
      Object.fromEntries(columns.filter((c) => c in row).map((c) => [c, row[c]])),
    ),
  };
}
