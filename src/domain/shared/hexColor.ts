const HEX_COLOR = /^#[0-9a-f]{6}$/;

/** Whether `value` is a colour the database accepts: lowercase `#rrggbb`, as a colour picker gives it. */
export const isHexColor = (value: unknown): value is string =>
  typeof value === 'string' && HEX_COLOR.test(value);
