const parse = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    // Not JSON as it is: the caller tries the object inside it.
  }
  return undefined;
};

export const readJson = (text: string): unknown =>
  parse(text) ?? parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
