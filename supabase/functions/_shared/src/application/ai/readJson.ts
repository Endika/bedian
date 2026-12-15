// Generated from src/application/ai/readJson.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
const parse = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    // Not JSON as it is: the caller tries the object inside it.
  }
  return undefined;
};

/** The JSON of the text, or else the object between its first `{` and its last `}`, whatever surrounds it (a code fence, a sentence); undefined if there is none. */
export const readJson = (text: string): unknown =>
  parse(text) ?? parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
