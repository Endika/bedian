import { Mismatch, type Parser, string } from '../../domain/shared/schema';
import { isUuid } from '../../domain/shared/uuid';

export const uuid: Parser<string> = (value) => {
  if (!isUuid(value)) throw new Mismatch();
  return value;
};

/** A string of `min` to `max` characters, counted as the database counts them: by code point. */
export const bounded =
  (min: number, max: number): Parser<string> =>
  (value) => {
    const text = string(value);
    const length = Array.from(text).length;
    if (length < min || length > max) throw new Mismatch();
    return text;
  };
