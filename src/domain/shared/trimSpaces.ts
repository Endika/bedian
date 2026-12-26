/** Only spaces, as the database's `btrim` does. */
export const trimSpaces = (text: string): string => text.replace(/^ +| +$/g, '');
