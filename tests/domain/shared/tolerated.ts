/** Nothing a field may be: a list with a list in it. */
const WRONG = [[]];

const without = (value: unknown, key: string): unknown =>
  Array.isArray(value)
    ? value
    : Object.fromEntries(Object.entries(value as object).filter(([other]) => other !== key));

const withWrong = (value: unknown, key: string, put: unknown): unknown =>
  Array.isArray(value)
    ? value.map((item, index) => (String(index) === key ? put : item))
    : { ...(value as object), [key]: put };

/**
 * Spoils `good` one field at a time, however deep, and says which spoiled ones `read` still takes: `path` for a field
 * with a wrong value and `path?` for one that is left out. A test lists the ones that are meant to be.
 */
export function tolerated(read: (raw: unknown) => unknown, good: unknown): string[] {
  if (read(good) === null) throw new Error('the good one is not good');
  const walk = (value: unknown, path: string, rebuild: (part: unknown) => unknown): string[] => {
    if (typeof value !== 'object' || value === null) return [];
    return Object.entries(value).flatMap(([key, item]) => {
      const here = path === '' ? key : `${path}.${key}`;
      const put = (part: unknown) => rebuild(withWrong(value, key, part));
      return [
        ...(read(put(WRONG)) === null ? [] : [here]),
        ...(Array.isArray(value) || read(rebuild(without(value, key))) === null
          ? []
          : [`${here}?`]),
        ...walk(item, here, put),
      ];
    });
  };
  return walk(good, '', (part) => part);
}

/** The objects of `good`, by their path, in which `read` takes a field it does not know. */
export function takesMore(read: (raw: unknown) => unknown, good: unknown): string[] {
  const walk = (value: unknown, path: string, rebuild: (part: unknown) => unknown): string[] => {
    if (typeof value !== 'object' || value === null) return [];
    const more = Array.isArray(value) || read(rebuild({ ...value, unknown: 1 })) === null;
    return [
      ...(more ? [] : [path]),
      ...Object.entries(value).flatMap(([key, item]) =>
        walk(item, path === '' ? key : `${path}.${key}`, (part) =>
          rebuild(withWrong(value, key, part)),
        ),
      ),
    ];
  };
  return walk(good, '', (part) => part);
}
