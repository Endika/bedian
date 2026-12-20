// Generated from src/application/character/schema.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
/** Reads untrusted JSON into a typed value, or throws `Mismatch`. Objects must have exactly the expected keys. */
export class Mismatch extends Error {
  constructor() {
    super('mismatch');
    this.name = 'Mismatch';
  }
}

export type Parser<T> = (value: unknown) => T;

/** The value the parser reads, or null when the data is not what it expects; any other failure is a bug and is thrown. */
export function readOrNull<T>(parse: Parser<T>, raw: unknown): T | null {
  try {
    return parse(raw);
  } catch (error) {
    if (error instanceof Mismatch) return null;
    throw error;
  }
}

const fail = (): never => {
  throw new Mismatch();
};

export const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export const string: Parser<string> = (value) => (typeof value === 'string' ? value : fail());

export const integer: Parser<number> = (value) =>
  Number.isInteger(value) ? (value as number) : fail();

export const finite: Parser<number> = (value) =>
  Number.isFinite(value) ? (value as number) : fail();

export const boolean: Parser<boolean> = (value) => (typeof value === 'boolean' ? value : fail());

export const literal =
  <T extends string | number>(...allowed: readonly T[]): Parser<T> =>
  (value) =>
    allowed.find((candidate) => candidate === value) ?? fail();

export const nullable =
  <T>(parse: Parser<T>): Parser<T | null> =>
  (value) =>
    value === null ? null : parse(value);

export const list =
  <T>(parse: Parser<T>): Parser<T[]> =>
  (value) =>
    Array.isArray(value) ? value.map((item) => parse(item)) : fail();

export const dictionary =
  <T>(parse: Parser<T>): Parser<Record<string, T>> =>
  (value) =>
    isObject(value)
      ? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, parse(item)]))
      : fail();

/** A dictionary whose keys come from a fixed set; the keys left out are simply absent. */
export const partial =
  <K extends string, T>(keys: readonly K[], parse: Parser<T>): Parser<Partial<Record<K, T>>> =>
  (value) =>
    isObject(value) && Object.keys(value).every((key) => keys.some((allowed) => allowed === key))
      ? (dictionary(parse)(value) as Partial<Record<K, T>>)
      : fail();

export const shape =
  <S extends Record<string, Parser<unknown>>>(
    spec: S,
  ): Parser<{ [K in keyof S]: ReturnType<S[K]> }> =>
  (value) => {
    const keys = Object.keys(spec);
    if (!isObject(value) || Object.keys(value).length !== keys.length) return fail();
    return Object.fromEntries(
      keys.map((key) => [
        key,
        Object.hasOwn(value, key) ? (spec[key] as Parser<unknown>)(value[key]) : fail(),
      ]),
    ) as { [K in keyof S]: ReturnType<S[K]> };
  };

/**
 * `base` with fields that may be absent: the ones that are not there are left out of what it reads, and the ones that
 * are there must read. What it reads is the base shape of what is sent without them, so a reader that expects
 * them keeps reading what a writer that does not know them sends.
 */
export const withOptional =
  <B extends object, O extends Record<string, Parser<unknown>>>(
    base: Parser<B>,
    optional: O,
  ): Parser<B & { [K in keyof O]?: ReturnType<O[K]> }> =>
  (value) => {
    if (!isObject(value)) return base(value) as never;
    const own = Object.keys(optional).filter((key) => Object.hasOwn(value, key));
    const rest = Object.fromEntries(Object.entries(value).filter(([key]) => !own.includes(key)));
    return {
      ...base(rest),
      ...Object.fromEntries(
        own.map((key) => [key, (optional[key] as Parser<unknown>)(value[key])]),
      ),
    } as never;
  };

/** One of several shapes, told apart by the string in the field `tag`. */
export const tagged =
  <T>(tag: string, cases: Readonly<Record<string, Parser<T>>>): Parser<T> =>
  (value) => {
    const kind = isObject(value) ? value[tag] : undefined;
    return typeof kind === 'string' && Object.hasOwn(cases, kind)
      ? (cases[kind] as Parser<T>)(value)
      : fail();
  };
