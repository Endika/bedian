// Generated from src/domain/shared/schema.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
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

type Read<Spec extends Record<string, Parser<unknown>>> = {
  [Field in keyof Spec]: ReturnType<Spec[Field]>;
};

/** An object with these fields. Whatever else it carries is left out: `shape` is the one that refuses it. */
export const fields =
  <Spec extends Record<string, Parser<unknown>>>(spec: Spec): Parser<Read<Spec>> =>
  (value) => {
    if (!isObject(value)) throw new Mismatch();
    return Object.fromEntries(
      Object.entries(spec).map(([field, parse]) => [field, parse(value[field])]),
    ) as Read<Spec>;
  };

/** A function that reads what comes from outside, or gives null when it is not what it has to be. */
export const reader =
  <T>(parse: Parser<T>) =>
  (raw: unknown): T | null =>
    readOrNull(parse, raw);

export const that =
  <T>(is: (value: unknown) => value is T): Parser<T> =>
  (value) => {
    if (is(value)) return value;
    throw new Mismatch();
  };

/** What `parse` reads, only when it `holds`: for what depends on several fields at once. */
export const where =
  <T>(parse: Parser<T>, holds: (read: T) => boolean): Parser<T> =>
  (value) => {
    const read = parse(value);
    if (holds(read)) return read;
    throw new Mismatch();
  };

export const mapped =
  <T, U>(parse: Parser<T>, to: (read: T) => U): Parser<U> =>
  (value) =>
    to(parse(value));

/** A field that may be left out, and what it is then. */
export function optional<T>(parse: Parser<T>): Parser<T | undefined>;
export function optional<T, const Otherwise>(
  parse: Parser<T>,
  otherwise: Otherwise,
): Parser<T | Otherwise>;
export function optional<T, Otherwise>(parse: Parser<T>, otherwise?: Otherwise) {
  return (value: unknown) => (value === undefined ? otherwise : parse(value));
}

/** A field that may be null or left out, which is the same. */
export const orNone = <T>(parse: Parser<T>): Parser<T | null> => optional(nullable(parse), null);

export const whole = (min: number, max: number): Parser<number> =>
  that(
    (value): value is number =>
      Number.isInteger(value) && (value as number) >= min && (value as number) <= max,
  );

/** A text as `clean` leaves it, when it leaves something. */
export const cleaned =
  <T>(clean: (text: string) => T | null): Parser<T> =>
  (value) => {
    const text = clean(string(value));
    if (text === null) throw new Mismatch();
    return text;
  };

export const between =
  <T>(min: number, max: number, parse: Parser<T>): Parser<T[]> =>
  (value) => {
    if (!Array.isArray(value) || value.length < min || value.length > max) throw new Mismatch();
    return list(parse)(value);
  };

/** A list with nothing twice, `keyOf` being what tells two of its items apart. */
export const distinct = <List extends readonly unknown[]>(
  parse: Parser<List>,
  keyOf: (item: List[number]) => unknown = (item) => item,
) => where(parse, (items) => new Set(items.map(keyOf)).size === items.length);

/** Reads an object as if it had these values where it has none: for what an older writer leaves out. */
export const filled =
  <T>(missing: Readonly<Record<string, unknown>>, parse: Parser<T>): Parser<T> =>
  (value) =>
    parse(isObject(value) ? { ...missing, ...value } : value);
