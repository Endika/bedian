/**
 * What `parse` takes and should not: `good` with each of the values of `wrong` in its field, one at a time. A test
 * expects none, and one that slips through is named with its field.
 */
export function slipsThrough(
  parse: (body: unknown) => unknown,
  good: object,
  wrong: Record<string, readonly unknown[]>,
): [string, unknown][] {
  if (parse(good) === null) throw new Error('the good body is not good');
  return Object.entries(wrong).flatMap(([field, values]) =>
    values
      .filter((value) => parse({ ...good, [field]: value }) !== null)
      .map((value): [string, unknown] => [field, value]),
  );
}
