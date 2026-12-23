// Generated from src/server/body.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { isObject, list, Mismatch, type Parser, readOrNull, string } from '../domain/shared/schema.ts';
import { isUuid } from './ids.ts';

/** What a reader of a body gives when the body is good. */
export type Body<Reader extends (...args: never[]) => unknown> = NonNullable<ReturnType<Reader>>;

type Read<Spec extends Record<string, Parser<unknown>>> = {
  [Field in keyof Spec]: ReturnType<Spec[Field]>;
};

/** An object with these fields. Whatever else it carries is left out, so it never reaches the handler. */
export const fields =
  <Spec extends Record<string, Parser<unknown>>>(spec: Spec): Parser<Read<Spec>> =>
  (value) => {
    if (!isObject(value)) throw new Mismatch();
    return Object.fromEntries(
      Object.entries(spec).map(([field, parse]) => [field, parse(value[field])]),
    ) as Read<Spec>;
  };

/** Reads the body of a request, or gives null when it is not what it has to be. */
export const reader =
  <T>(parse: Parser<T>) =>
  (body: unknown): T | null =>
    readOrNull(parse, body);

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
export const optional =
  <T, Otherwise = undefined>(
    parse: Parser<T>,
    otherwise?: Otherwise,
  ): Parser<T | (undefined extends Otherwise ? undefined : Otherwise)> =>
  (value) =>
    value === undefined ? (otherwise as never) : parse(value);

/** An id, in lower case so that the same one is always the same text. */
export const uuid: Parser<string> = (value) => that(isUuid)(value).toLowerCase();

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
